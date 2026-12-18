import { Context, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import type { ArchiveReason } from "@zenvie/contracts/wishlists/archived-wish";
import { WishNotFound } from "@zenvie/contracts/wishlists/wish";
import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { WishlistNotFound } from "@zenvie/contracts/wishlists/wishlist";

import { inTransaction } from "#/modules/database/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import type { WishSubject } from "#/modules/notifications/index.ts";
import {
  makeContributorQueries,
  makeReserverQueries,
} from "#/modules/reservations/index.ts";
import { WishPictures } from "#/modules/wish-pictures/index.ts";
import { makeWishQueries } from "#/modules/wishlists/lib/wish-queries.ts";

const wishFound = Effect.fromOption(() => WishNotFound.make({}));

const wishlistFound = Effect.fromOption(() => WishlistNotFound.make({}));

type ReservedWish = Option.Option.Value<
  Effect.Success<
    ReturnType<Effect.Success<typeof makeReserverQueries>["reservedWish"]>
  >
>;

const changed = (
  before: ReservedWish,
  after: Pick<ReservedWish, "note" | "price" | "title" | "url">
) =>
  before.title !== after.title ||
  before.url !== after.url ||
  before.price !== after.price ||
  before.note !== after.note;

const contributedTo = <Subject extends WishSubject>(subject: Subject) => ({
  ...subject,
  details: { ...subject.details, contributed: true },
});

const makeWishes = Effect.gen(function* makeWishes() {
  const queries = yield* makeWishQueries;

  const ownedWishlist = (ownerId: string, id: string) =>
    queries.ownedWishlist({ id, ownerId }).pipe(Effect.flatMap(wishlistFound));

  const reservers = yield* makeReserverQueries;
  const contributors = yield* makeContributorQueries;
  const notifications = yield* Notifications;
  const sql = yield* SqlClient.SqlClient;
  const pictures = yield* WishPictures;

  const tellReserver = (
    ownerId: string,
    id: string,
    reserved: Option.Option<ReservedWish>,
    subject: (reserved: ReservedWish) => WishSubject
  ) =>
    Option.match(reserved, {
      onNone: () => Effect.void,
      onSome: Effect.fn(function* tellGivers(wish) {
        const told = subject(wish);

        yield* notifications.leave({
          ...told,
          causedBy: ownerId,
          subjectId: id,
          userId: wish.reserverId,
        });

        for (const userId of yield* contributors.contributorsOfWish(id)) {
          yield* notifications.leave({
            ...contributedTo(told),
            causedBy: ownerId,
            subjectId: id,
            userId,
          });
        }
      }),
    });

  const edit = Effect.fn("Wishes.edit")(function* edit(
    ownerId: string,
    id: string,
    input: typeof WishInput.Type
  ) {
    const before = yield* reservers.reservedWish(id);

    const wish = yield* queries
      .update({ id, ownerId }, input)
      .pipe(Effect.flatMap(wishFound));

    yield* tellReserver(
      ownerId,
      id,
      before.pipe(Option.filter((reserved) => changed(reserved, wish))),
      ({ ownerName }) => ({
        details: { ownerName, wishTitle: wish.title },
        kind: "wish-changed",
      })
    );

    return wish;
  }, inTransaction(sql));

  const archive = Effect.fn("Wishes.archive")(function* archive(
    ownerId: string,
    id: string,
    reason: typeof ArchiveReason.Type
  ) {
    const wish = yield* queries
      .archive({ id, ownerId }, reason)
      .pipe(Effect.flatMap(wishFound));

    yield* tellReserver(
      ownerId,
      id,
      yield* reservers.reservedWish(id),
      ({ ownerName }) => ({
        details: { ownerName, reason, wishTitle: wish.title },
        kind: "wish-archived",
      })
    );

    return wish;
  }, inTransaction(sql));

  const remove = Effect.fn("Wishes.delete")(function* remove(
    ownerId: string,
    id: string
  ) {
    yield* queries.softDelete({ id, ownerId }).pipe(Effect.flatMap(wishFound));

    yield* tellReserver(
      ownerId,
      id,
      yield* reservers.reservedWish(id),
      ({ ownerName, title }) => ({
        details: { ownerName, wishTitle: title },
        kind: "wish-deleted",
      })
    );

    return yield* pictures.drop(id);
  }, inTransaction(sql));

  const copy = Effect.fn("Wishes.copy")(function* copy(
    userId: string,
    id: string,
    wishlistId: string
  ) {
    const target = yield* queries
      .copyTarget({ id: wishlistId, ownerId: userId })
      .pipe(Effect.flatMap(wishlistFound));

    const source = yield* queries
      .copySource({ id, userId })
      .pipe(Effect.flatMap(wishFound));

    if (source.wishlistId === wishlistId) {
      return yield* Effect.fail(WishlistNotFound.make({}));
    }

    const wish = yield* queries.insert(
      wishlistId,
      {
        note: null,
        price: source.currency === target.currency ? source.price : null,
        title: source.title,
        url: source.url,
      },
      source.pictureHash
    );

    if (source.pictureHash !== null) {
      yield* pictures.copyOf({ id, pictureHash: source.pictureHash }, wish.id);
    }

    return wish;
  }, inTransaction(sql));

  return {
    add: (ownerId: string, wishlistId: string, input: typeof WishInput.Type) =>
      ownedWishlist(ownerId, wishlistId).pipe(
        Effect.flatMap(() => queries.insert(wishlistId, input)),
        Effect.withSpan("Wishes.add")
      ),
    archive,
    archived: (ownerId: string, wishlistId: string) =>
      ownedWishlist(ownerId, wishlistId).pipe(
        Effect.flatMap(() => queries.archivedOf(wishlistId)),
        Effect.withSpan("Wishes.archived")
      ),
    copy,
    delete: (ownerId: string, id: string) =>
      remove(ownerId, id).pipe(pictures.deleteAfter(id)),
    edit,
    live: (ownerId: string, wishlistId: string) =>
      ownedWishlist(ownerId, wishlistId).pipe(
        Effect.flatMap(() => queries.liveOf(wishlistId)),
        Effect.withSpan("Wishes.live")
      ),
    restore: (ownerId: string, id: string) =>
      queries
        .restore({ id, ownerId })
        .pipe(Effect.flatMap(wishFound), Effect.withSpan("Wishes.restore")),
  };
});

export class Wishes extends Context.Service<Wishes>()(
  "@zenvie/server/wishlists/Wishes",
  {
    make: makeWishes,
  }
) {
  static readonly layer = Layer.effect(Wishes, makeWishes).pipe(
    Layer.provide([Notifications.layer, WishPictures.layer])
  );
}
