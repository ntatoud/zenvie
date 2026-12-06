import { Context, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import type {
  WishArchivedDetails,
  WishDetails,
} from "@zenvie/contracts/notifications/notification";
import type {
  ArchivedWish,
  ArchiveReason,
} from "@zenvie/contracts/wishlists/archived-wish";
import { WishNotFound } from "@zenvie/contracts/wishlists/wish";
import type { OwnedWish, WishInput } from "@zenvie/contracts/wishlists/wish";
import { WishlistNotFound } from "@zenvie/contracts/wishlists/wishlist";

import { inTransaction } from "#/modules/database/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import { makeReserverQueries } from "#/modules/wishlists/lib/reserver-queries.ts";
import { makeWishQueries } from "#/modules/wishlists/lib/wish-queries.ts";

type WishlistMissing = typeof WishlistNotFound.Type;

type WishMissing = typeof WishNotFound.Type;

const wishFound = Effect.fromOption(() => WishNotFound.make({}));

const wishlistFound = Effect.fromOption(() => WishlistNotFound.make({}));

type ReservedWish = Option.Option.Value<
  Effect.Success<
    ReturnType<Effect.Success<typeof makeReserverQueries>["reservedWish"]>
  >
>;

/** What the User who reserved a Wish is told of it. */
type WishSubject =
  | {
      readonly kind: "wish-changed" | "wish-deleted";
      readonly details: typeof WishDetails.Type;
    }
  | {
      readonly kind: "wish-archived";
      readonly details: typeof WishArchivedDetails.Type;
    };

/** What a reserver is told changed: the title, link, price or note. */
const changed = (
  before: ReservedWish,
  after: Pick<ReservedWish, "note" | "price" | "title" | "url">
) =>
  before.title !== after.title ||
  before.url !== after.url ||
  before.price !== after.price ||
  before.note !== after.note;

/**
 * The Wishes of their Owner. Every action takes the Owner's id and touches
 * only Wishes of their live Wishlists: another User's is not found. An
 * archived Wish leaves `live` for `archived` until it is restored.
 */
export class Wishes extends Context.Service<
  Wishes,
  {
    readonly live: (
      ownerId: string,
      wishlistId: string
    ) => Effect.Effect<readonly OwnedWish[], WishlistMissing>;
    readonly add: (
      ownerId: string,
      wishlistId: string,
      input: typeof WishInput.Type
    ) => Effect.Effect<OwnedWish, WishlistMissing>;
    readonly edit: (
      ownerId: string,
      id: string,
      input: typeof WishInput.Type
    ) => Effect.Effect<OwnedWish, WishMissing>;
    readonly delete: (
      ownerId: string,
      id: string
    ) => Effect.Effect<void, WishMissing>;
    readonly archived: (
      ownerId: string,
      wishlistId: string
    ) => Effect.Effect<readonly ArchivedWish[], WishlistMissing>;
    readonly archive: (
      ownerId: string,
      id: string,
      reason: typeof ArchiveReason.Type
    ) => Effect.Effect<ArchivedWish, WishMissing>;
    readonly restore: (
      ownerId: string,
      id: string
    ) => Effect.Effect<OwnedWish, WishMissing>;
  }
>()("@zenvie/server/wishlists/Wishes") {
  static readonly layer = Layer.effect(
    Wishes,
    Effect.gen(function* layer() {
      const queries = yield* makeWishQueries;

      const ownedWishlist = (ownerId: string, id: string) =>
        queries
          .ownedWishlist({ id, ownerId })
          .pipe(Effect.flatMap(wishlistFound));

      const reservers = yield* makeReserverQueries;
      const notifications = yield* Notifications;
      const sql = yield* SqlClient.SqlClient;

      // The Wish `id` and who reserved it, as they are now.
      const reservedWish = (id: string) => reservers.reservedWish(id);

      // Leaves the User who reserved the Wish `id` what `subject` says of it,
      // when `reserved` holds them.
      const tellReserver = (
        ownerId: string,
        id: string,
        reserved: Option.Option<ReservedWish>,
        subject: (reserved: ReservedWish) => WishSubject
      ) =>
        Option.match(reserved, {
          onNone: () => Effect.void,
          onSome: (wish) =>
            notifications.leave({
              ...subject(wish),
              causedBy: ownerId,
              subjectId: id,
              userId: wish.reserverId,
            }),
        });

      const edit = Effect.fn("Wishes.edit")(function* edit(
        ownerId: string,
        id: string,
        input: typeof WishInput.Type
      ) {
        const before = yield* reservedWish(id);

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
          yield* reservedWish(id),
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
        yield* queries
          .softDelete({ id, ownerId })
          .pipe(Effect.flatMap(wishFound));

        yield* tellReserver(
          ownerId,
          id,
          yield* reservedWish(id),
          ({ ownerName, title }) => ({
            details: { ownerName, wishTitle: title },
            kind: "wish-deleted",
          })
        );
      }, inTransaction(sql));

      return Wishes.of({
        add: (ownerId, wishlistId, input) =>
          ownedWishlist(ownerId, wishlistId).pipe(
            Effect.flatMap(() => queries.insert(wishlistId, input)),
            Effect.withSpan("Wishes.add")
          ),
        archive,
        archived: (ownerId, wishlistId) =>
          ownedWishlist(ownerId, wishlistId).pipe(
            Effect.flatMap(() => queries.archivedOf(wishlistId)),
            Effect.withSpan("Wishes.archived")
          ),
        delete: remove,
        edit,
        live: (ownerId, wishlistId) =>
          ownedWishlist(ownerId, wishlistId).pipe(
            Effect.flatMap(() => queries.liveOf(wishlistId)),
            Effect.withSpan("Wishes.live")
          ),
        restore: (ownerId, id) =>
          queries
            .restore({ id, ownerId })
            .pipe(Effect.flatMap(wishFound), Effect.withSpan("Wishes.restore")),
      });
    })
  ).pipe(Layer.provide(Notifications.layer));
}
