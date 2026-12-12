import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import { CircleNotFound } from "@zenvie/contracts/circles/circle";
import { FriendNotFound } from "@zenvie/contracts/friends/friend";
import type { Audience } from "@zenvie/contracts/wishlists/audience";
import {
  WISHLIST_LIMIT,
  WishlistLimitReached,
  WishlistNotFound,
} from "@zenvie/contracts/wishlists/wishlist";
import type { NewWishlist } from "@zenvie/contracts/wishlists/wishlist";

import { makeAudienceQueries } from "#/modules/audiences/index.ts";
import { inTransaction } from "#/modules/database/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import {
  makeContributorQueries,
  makeReserverQueries,
} from "#/modules/reservations/index.ts";
import { WishPictures } from "#/modules/wish-pictures/index.ts";
import { todayUtc } from "#/modules/wishlists/lib/order.ts";
import { makeWishlistQueries } from "#/modules/wishlists/lib/queries.ts";
import type { WishlistChanges } from "#/modules/wishlists/lib/queries.ts";

const found = Effect.fromOption(() => WishlistNotFound.make({}));

const distinctIds = (
  audience: typeof Audience.Type,
  key: "circleIds" | "friendIds"
) =>
  audience.kind === "some"
    ? [...new Set(audience[key].map((id) => id.toLowerCase()))]
    : [];

const makeWishlists = Effect.gen(function* makeWishlists() {
  const queries = yield* makeWishlistQueries;
  const audiences = yield* makeAudienceQueries;
  const sql = yield* SqlClient.SqlClient;
  const reservers = yield* makeReserverQueries;
  const contributors = yield* makeContributorQueries;
  const notifications = yield* Notifications;
  const pictures = yield* WishPictures;

  const list = (ownerId: string) =>
    todayUtc.pipe(
      Effect.flatMap((on) => queries.listOf({ ownerId, today: on })),
      Effect.withSpan("Wishlists.list")
    );

  const update = (
    ownerId: string,
    id: string,
    changes: typeof WishlistChanges.Type
  ) => queries.update({ id, ownerId }, changes).pipe(Effect.flatMap(found));

  // WARNING: lock the Audience's Circles and Friends before the Wishlist, the order a delete takes (ADR 0010).
  const lockMembers = Effect.fn("Wishlists.lockMembers")(function* lockMembers(
    ownerId: string,
    audience: typeof Audience.Type
  ) {
    const circleIds = distinctIds(audience, "circleIds");
    const friendIds = distinctIds(audience, "friendIds");

    if (
      (yield* audiences.countLockedCircles(ownerId, circleIds)) <
      circleIds.length
    ) {
      return yield* Effect.fail(CircleNotFound.make({}));
    }

    if (
      (yield* audiences.countLockedFriends(ownerId, friendIds)) <
      friendIds.length
    ) {
      return yield* Effect.fail(FriendNotFound.make({}));
    }

    return { circleIds, friendIds, kind: audience.kind };
  });

  const writeAudience = (
    ownerId: string,
    wishlistId: string,
    { kind, ...members }: Effect.Success<ReturnType<typeof lockMembers>>
  ) =>
    audiences
      .replace({ ...members, wishlistId })
      .pipe(Effect.andThen(update(ownerId, wishlistId, { audience: kind })));

  const tellNewViewers = Effect.fn("Wishlists.tellNewViewers")(
    function* tellNewViewers(
      ownerId: string,
      wishlistId: string,
      before: ReadonlySet<string>
    ) {
      const viewers = yield* audiences.viewersOf({
        id: wishlistId,
        ownerId,
      });

      yield* Effect.forEach(
        viewers.filter((viewerId) => !before.has(viewerId)),
        (viewerId) =>
          notifications.leave({
            causedBy: ownerId,
            kind: "shared-wishlist",
            subjectId: wishlistId,
            userId: viewerId,
          }),
        { discard: true }
      );
    }
  );

  const create = Effect.fn("Wishlists.create")(function* create(
    ownerId: string,
    { audience, ...input }: typeof NewWishlist.Type
  ) {
    const members =
      audience === undefined
        ? undefined
        : yield* lockMembers(ownerId, audience);

    yield* queries.lockOwner(ownerId);

    if ((yield* queries.countOf(ownerId)) >= WISHLIST_LIMIT) {
      return yield* Effect.fail(WishlistLimitReached.make({}));
    }

    const inserted = yield* queries.insert({ ...input, ownerId });

    const created =
      members === undefined
        ? inserted
        : yield* writeAudience(ownerId, inserted.id, members).pipe(
            Effect.catchTag("WishlistNotFound", Effect.die)
          );

    yield* tellNewViewers(ownerId, created.id, new Set());

    return created;
  }, inTransaction(sql));

  const setAudience = Effect.fn("Wishlists.setAudience")(function* setAudience(
    ownerId: string,
    id: string,
    audience: typeof Audience.Type
  ) {
    const members = yield* lockMembers(ownerId, audience);

    // WARNING: clear the Audience rows before the Wishlist's own, the order a delete takes (ADR 0010).
    yield* audiences.lockRows(id);

    if (!(yield* queries.lockOwned({ id, ownerId }))) {
      return yield* Effect.fail(WishlistNotFound.make({}));
    }

    const before = yield* audiences.viewersOf({ id, ownerId });
    const changed = yield* writeAudience(ownerId, id, members);

    yield* tellNewViewers(ownerId, id, new Set(before));

    return changed;
  }, inTransaction(sql));

  const tellContributors = Effect.fn(function* tellContributors(
    ownerId: string,
    id: string,
    held: Effect.Success<ReturnType<typeof reservers.reserversOfWishlist>>
  ) {
    const told = new Set(held.map(({ reserverId }) => reserverId));
    const [first] = held;
    const userIds = yield* contributors.contributorsOfWishlist(id);

    if (first === undefined) {
      return;
    }

    const { ownerName, wishlistName } = first;

    yield* Effect.forEach(
      userIds.filter((userId) => !told.has(userId)),
      (userId) =>
        notifications.leave({
          causedBy: ownerId,
          details: { contributed: true, ownerName, wishlistName },
          kind: "wishlist-deleted",
          subjectId: id,
          userId,
        }),
      { discard: true }
    );
  });

  const remove = Effect.fn("Wishlists.delete")(function* remove(
    ownerId: string,
    id: string
  ) {
    yield* queries.softDelete({ id, ownerId }).pipe(Effect.flatMap(found));

    const held = yield* reservers.reserversOfWishlist(id);

    yield* Effect.forEach(
      held,
      ({ ownerName, reserverId, wishlistName }) =>
        notifications.leave({
          causedBy: ownerId,
          details: { ownerName, wishlistName },
          kind: "wishlist-deleted",
          subjectId: id,
          userId: reserverId,
        }),
      { discard: true }
    );

    yield* tellContributors(ownerId, id, held);

    return yield* pictures.dropOfWishlist(id);
  }, inTransaction(sql));

  return {
    changeCurrency: (ownerId: string, id: string, currency: string) =>
      update(ownerId, id, { currency }).pipe(
        Effect.withSpan("Wishlists.changeCurrency")
      ),
    create,
    delete: (ownerId: string, id: string) =>
      remove(ownerId, id).pipe(Effect.flatMap(pictures.deleteAll)),
    list,
    rename: (ownerId: string, id: string, name: string) =>
      update(ownerId, id, { name }).pipe(Effect.withSpan("Wishlists.rename")),
    setAudience,
    setEventDate: (ownerId: string, id: string, eventDate: string | null) =>
      update(ownerId, id, { eventDate }).pipe(
        Effect.withSpan("Wishlists.setEventDate")
      ),
  };
});

export class Wishlists extends Context.Service<Wishlists>()(
  "@zenvie/server/wishlists/Wishlists",
  {
    make: makeWishlists,
  }
) {
  static readonly layer = Layer.effect(Wishlists, makeWishlists).pipe(
    Layer.provide([Notifications.layer, WishPictures.layer])
  );
}
