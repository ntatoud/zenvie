import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import {
  FriendWishlistHeader,
  FriendWishlistSummary,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { executor } from "@zenvie/effect-kysely/kysely";

import {
  friendSees,
  sharedWithAllFriendsColumn,
} from "#/modules/audiences/index.ts";
import { wishesWithReservation } from "#/modules/reservations/index.ts";
import { makeWishPictureUrl } from "#/modules/wish-pictures/index.ts";
import { inV1Order, isPast, todayUtc } from "#/modules/wishlists/lib/order.ts";
import {
  eventDateColumn,
  liveWishlists,
  wishCountColumn,
} from "#/modules/wishlists/lib/queries.ts";
import { wishColumns } from "#/modules/wishlists/lib/wish-queries.ts";
import { WishRow } from "#/modules/wishlists/lib/wish-row.ts";

const liveWishesWithReservation = () =>
  wishesWithReservation()
    .select(wishColumns.map((column) => `wishes.${column}` as const))
    .where("wishes.deletedAt", "is", null)
    .where("wishes.archivedAt", "is", null)
    .orderBy("wishes.createdAt", "desc")
    .orderBy("wishes.id", "desc");

export const secretWishesWithReservation = () =>
  liveWishesWithReservation()
    .innerJoin("users as adders", "adders.id", "wishes.addedById")
    .select(["adders.displayName as adderDisplayName", "adders.id as adderId"]);

export const FriendWishRow = Schema.Struct({
  ...WishRow.fields,
  openToSharing: Schema.NullOr(Schema.Boolean),
  purchasePrice: Schema.NullOr(Schema.Int),
  reservationComment: Schema.NullOr(Schema.String),
  reserverDisplayName: Schema.NullOr(Schema.String),
  reserverId: Schema.NullOr(Schema.String),
  updatedSinceReserved: Schema.NullOr(Schema.Boolean),
});

export const SecretWishRow = Schema.Struct({
  ...FriendWishRow.fields,
  adderDisplayName: Schema.String,
  adderId: Schema.String,
});

const Viewer = Schema.Struct({
  ownerId: Schema.String,
  viewerId: Schema.String,
});

const OwnerOn = Schema.Struct({ ...Viewer.fields, today: Schema.String });

const seenWishlists = ({ ownerId, viewerId }: typeof Viewer.Type) =>
  liveWishlists(ownerId).where(friendSees(viewerId));

/**
 * The queries of a Friend's Wishlists: those whose Audience holds the
 * viewer, a Friend of their Owner. A SqlError, or a row that does not decode, is a defect.
 */
export const makeFriendWishlistQueries = Effect.gen(
  function* makeFriendWishlistQueries() {
    const execute = yield* executor;
    const withPictureUrl = yield* makeWishPictureUrl;

    const liveWishlistsOf = SqlSchema.findAll({
      Request: OwnerOn,
      Result: FriendWishlistSummary,
      execute: (owner) =>
        execute(
          seenWishlists(owner)
            .select([
              "id",
              "name",
              "currency",
              eventDateColumn,
              isPast(owner.today),
              sharedWithAllFriendsColumn,
              wishCountColumn,
            ])
            .$call(inV1Order(owner.today))
        ),
    });

    const liveWishlistOf = SqlSchema.findOneOption({
      Request: Schema.Struct({ ...Viewer.fields, id: Schema.String }),
      Result: FriendWishlistHeader,
      execute: ({ id, ...viewer }) =>
        execute(
          seenWishlists(viewer)
            .select(["id", "name", "currency", sharedWithAllFriendsColumn])
            .where("id", "=", id)
        ),
    });

    const visibleWishesOf = SqlSchema.findAll({
      Request: Schema.String,
      Result: FriendWishRow,
      execute: (wishlistId) =>
        execute(
          liveWishesWithReservation()
            .where("wishes.wishlistId", "=", wishlistId)
            .where("wishes.addedById", "is", null)
        ),
    });

    const secretWishesOf = SqlSchema.findAll({
      Request: Schema.String,
      Result: SecretWishRow,
      execute: (wishlistId) =>
        execute(
          secretWishesWithReservation().where(
            "wishes.wishlistId",
            "=",
            wishlistId
          )
        ),
    });

    const onToday = <A, E, R>(
      viewer: typeof Viewer.Type,
      query: (owner: typeof OwnerOn.Type) => Effect.Effect<A, E, R>
    ) =>
      todayUtc.pipe(
        Effect.flatMap((today) => query({ ...viewer, today })),
        Effect.orDie
      );

    return {
      liveWishlistOf: (viewer: typeof Viewer.Type & { readonly id: string }) =>
        liveWishlistOf(viewer).pipe(Effect.orDie),
      liveWishlistsOf: (viewer: typeof Viewer.Type) =>
        onToday(viewer, liveWishlistsOf),
      secretWishesOf: (wishlistId: string) =>
        secretWishesOf(wishlistId).pipe(
          Effect.map((rows) => rows.map(withPictureUrl)),
          Effect.orDie
        ),
      visibleWishesOf: (wishlistId: string) =>
        visibleWishesOf(wishlistId).pipe(
          Effect.map((rows) => rows.map(withPictureUrl)),
          Effect.orDie
        ),
    };
  }
);
