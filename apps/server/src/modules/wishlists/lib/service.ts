import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import { CircleNotFound } from "@zenvie/contracts/circles/circle";
import { FriendNotFound } from "@zenvie/contracts/friends/friend";
import type { Audience } from "@zenvie/contracts/wishlists/audience";
import type { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import {
  WISHLIST_LIMIT,
  WishlistLimitReached,
  WishlistNotFound,
} from "@zenvie/contracts/wishlists/wishlist";
import type {
  NewWishlist,
  Wishlist,
} from "@zenvie/contracts/wishlists/wishlist";

import { makeAudienceQueries } from "#/modules/audiences/index.ts";
import { inTransaction } from "#/modules/database/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import { todayUtc } from "#/modules/wishlists/lib/order.ts";
import { makeWishlistQueries } from "#/modules/wishlists/lib/queries.ts";
import type { WishlistChanges } from "#/modules/wishlists/lib/queries.ts";
import { makeReserverQueries } from "#/modules/wishlists/lib/reserver-queries.ts";

type NotFound = typeof WishlistNotFound.Type;

/** A Some named a Circle or a User that is not the Owner's. */
type AudienceRefused = typeof CircleNotFound.Type | typeof FriendNotFound.Type;

const found = Effect.fromOption(() => WishlistNotFound.make({}));

/**
 * The ids a Some names in `key`, each once, or none for another kind. A UUID
 * may come in either letter case; Postgres compares them without it.
 */
const distinctIds = (
  audience: typeof Audience.Type,
  key: "circleIds" | "friendIds"
) =>
  audience.kind === "some"
    ? [...new Set(audience[key].map((id) => id.toLowerCase()))]
    : [];

/**
 * The Wishlists of their Owner. Every action takes the Owner's id and touches
 * only their live Wishlists: another User's, or a deleted one, is not found.
 */
export class Wishlists extends Context.Service<
  Wishlists,
  {
    readonly list: (
      ownerId: string
    ) => Effect.Effect<readonly ListedWishlist[]>;
    readonly create: (
      ownerId: string,
      input: typeof NewWishlist.Type
    ) => Effect.Effect<
      Wishlist,
      typeof WishlistLimitReached.Type | AudienceRefused
    >;
    readonly rename: (
      ownerId: string,
      id: string,
      name: string
    ) => Effect.Effect<Wishlist, NotFound>;
    readonly changeCurrency: (
      ownerId: string,
      id: string,
      currency: string
    ) => Effect.Effect<Wishlist, NotFound>;
    readonly setEventDate: (
      ownerId: string,
      id: string,
      eventDate: string | null
    ) => Effect.Effect<Wishlist, NotFound>;
    readonly setAudience: (
      ownerId: string,
      id: string,
      audience: typeof Audience.Type
    ) => Effect.Effect<Wishlist, NotFound | AudienceRefused>;
    readonly delete: (
      ownerId: string,
      id: string
    ) => Effect.Effect<void, NotFound>;
  }
>()("@zenvie/server/wishlists/Wishlists") {
  static readonly layer = Layer.effect(
    Wishlists,
    Effect.gen(function* layer() {
      const queries = yield* makeWishlistQueries;
      const audiences = yield* makeAudienceQueries;
      const sql = yield* SqlClient.SqlClient;
      const reservers = yield* makeReserverQueries;
      const notifications = yield* Notifications;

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

      // The kind, and the Circles and Friends a Some names, each the Owner's
      // and locked `for share`, or none for another kind. Taken before any
      // Wishlist's lock: a Circle's delete or a Friendship's end locks them
      // first, then the Wishlist, from the trigger (ADR 0010).
      const lockMembers = Effect.fn("Wishlists.lockMembers")(
        function* lockMembers(ownerId: string, audience: typeof Audience.Type) {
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
        }
      );

      // Writes the members, then the kind, and returns the Wishlist. The kind
      // goes last: a Some read before its rows would name nobody.
      const writeAudience = (
        ownerId: string,
        wishlistId: string,
        { kind, ...members }: Effect.Success<ReturnType<typeof lockMembers>>
      ) =>
        audiences
          .replace({ ...members, wishlistId })
          .pipe(
            Effect.andThen(update(ownerId, wishlistId, { audience: kind }))
          );

      // Each Friend the Wishlist became visible to, but those in `before`,
      // learns that it was shared with them; never with whom else.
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

      // Up to WISHLIST_LIMIT live Wishlists per User; a deleted one does not
      // count. The Owner's lock makes two racing creates count in turn.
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

        // The Wishlist was just inserted: not finding it is a defect.
        const created =
          members === undefined
            ? inserted
            : yield* writeAudience(ownerId, inserted.id, members).pipe(
                Effect.catchTag("WishlistNotFound", Effect.die)
              );

        yield* tellNewViewers(ownerId, created.id, new Set());

        return created;
      }, inTransaction(sql));

      const setAudience = Effect.fn("Wishlists.setAudience")(
        function* setAudience(
          ownerId: string,
          id: string,
          audience: typeof Audience.Type
        ) {
          const members = yield* lockMembers(ownerId, audience);

          // The rows the change clears, before the Wishlist: the order a
          // delete of one of them takes, then its trigger (ADR 0010).
          yield* audiences.lockRows(id);

          if (!(yield* queries.lockOwned({ id, ownerId }))) {
            return yield* Effect.fail(WishlistNotFound.make({}));
          }

          const before = yield* audiences.viewersOf({ id, ownerId });
          const changed = yield* writeAudience(ownerId, id, members);

          yield* tellNewViewers(ownerId, id, new Set(before));

          return changed;
        },
        inTransaction(sql)
      );

      // Each User who held a Reservation on it learns it is gone.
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
      }, inTransaction(sql));

      return Wishlists.of({
        changeCurrency: (ownerId, id, currency) =>
          update(ownerId, id, { currency }).pipe(
            Effect.withSpan("Wishlists.changeCurrency")
          ),
        create,
        delete: remove,
        list,
        rename: (ownerId, id, name) =>
          update(ownerId, id, { name }).pipe(
            Effect.withSpan("Wishlists.rename")
          ),
        setAudience,
        setEventDate: (ownerId, id, eventDate) =>
          update(ownerId, id, { eventDate }).pipe(
            Effect.withSpan("Wishlists.setEventDate")
          ),
      });
    })
  ).pipe(Layer.provide(Notifications.layer));
}
