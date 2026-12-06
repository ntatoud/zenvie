import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import {
  OwnWish,
  ReservationNotFound,
  WishAlreadyReserved,
  WishArchived,
} from "@zenvie/contracts/wishlists/reservation";
import type { MyReservation } from "@zenvie/contracts/wishlists/reservation";
import { ReservationStillLive } from "@zenvie/contracts/wishlists/reserved";
import type {
  ReservedGroup,
  ReservedWishState,
} from "@zenvie/contracts/wishlists/reserved";
import { WishNotFound } from "@zenvie/contracts/wishlists/wish";

import { inTransaction } from "#/modules/database/index.ts";
import { Friends } from "#/modules/friends/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import { makeReservationQueries } from "#/modules/wishlists/lib/reservation-queries.ts";

type Reservation = typeof MyReservation.Type;

type State = typeof ReservedWishState.Type;

type ReservedRow = Effect.Success<
  ReturnType<Effect.Success<typeof makeReservationQueries>["reservedBy"]>
>[number];

/** Where a reserved Wish stands; a deleted Wish wins over its deleted Wishlist. */
const stateOf = ({
  archiveReason,
  wishDeleted,
  wishlistDeleted,
}: ReservedRow): State => {
  if (wishDeleted) {
    return { _tag: "WishDeleted" };
  }

  if (wishlistDeleted) {
    return { _tag: "WishlistDeleted" };
  }

  return archiveReason === null
    ? { _tag: "Active" }
    : { _tag: "Archived", reason: archiveReason };
};

/**
 * The rows of a User's Reservations, in their order, as groups: one per
 * Owner.
 */
const groupByOwner = (
  rows: readonly ReservedRow[]
): (typeof ReservedGroup.Type)[] => {
  const groups = new Map<string, typeof ReservedGroup.Type>();

  for (const row of rows) {
    const group = groups.get(row.ownerId) ?? {
      owner: {
        displayName: row.ownerDisplayName,
        handle: row.ownerHandle,
        id: row.ownerId,
      },
      reservations: [],
    };

    groups.set(row.ownerId, {
      ...group,
      reservations: [
        ...group.reservations,
        {
          comment: row.comment,
          currency: row.currency,
          note: row.note,
          price: row.price,
          secret: row.secret,
          state: stateOf(row),
          title: row.title,
          updatedSinceReserved: row.updatedSinceReserved,
          url: row.url,
          wishId: row.wishId,
          wishlistName: row.wishlistName,
        },
      ],
    });
  }

  return [...groups.values()];
};

/** The comment as kept: trimmed by the contract, and empty is none. */
const kept = (comment: string | null) =>
  comment === null || comment === "" ? null : comment;

type Queries = Effect.Success<typeof makeReservationQueries>;

interface Deps {
  readonly queries: Queries;
  readonly friends: Friends["Service"];
  readonly notifications: Notifications["Service"];
}

/**
 * Who sees a Wish outside their Audience: nobody (`"audience"`), or only the
 * Friend who reserved it before losing sight (`"reserver"`), to cancel it.
 */
type Sight = "audience" | "reserver";

interface Lookup {
  readonly userId: string;
  readonly wishId: string;
  /** Holds the Friendship until the transaction ends. */
  readonly hold?: boolean;
  readonly sight?: Sight;
}

/**
 * The live Wish `wishId` of a Friend of `userId`, in sight as `sight` says
 * (`"audience"` by default); the Owner's own is `OwnWish`, but a Secret Wish
 * on their Wishlist, which they never learn of, is not found. Any other Wish is
 * not found, as if it did not exist.
 */
const friendWish = Effect.fn(function* friendWish(
  { friends, queries }: Deps,
  { hold = false, sight = "audience", userId, wishId }: Lookup
) {
  const areFriends = hold ? friends.holdFriendship : friends.areFriends;

  const wish = yield* queries
    .liveWish({ userId, wishId })
    .pipe(Effect.flatMap(Effect.fromOption(() => WishNotFound.make({}))));

  // A Secret Wish on the Owner's own Wishlist is unknown to them.
  if (wish.ownerId === userId) {
    return yield* Effect.fail(
      wish.secret ? WishNotFound.make({}) : OwnWish.make({})
    );
  }

  if (!(yield* areFriends(userId, wish.ownerId))) {
    return yield* Effect.fail(WishNotFound.make({}));
  }

  const keptByReserver = sight === "reserver" && wish.reserverId === userId;

  if (!(wish.seen || keptByReserver)) {
    return yield* Effect.fail(WishNotFound.make({}));
  }

  return wish;
});

/** As `friendWish`, but the Owner's own is not found: they reserved nothing. */
const reservedWish = (deps: Deps, lookup: Lookup) =>
  friendWish(deps, lookup).pipe(
    Effect.catchTag("OwnWish", () => Effect.fail(WishNotFound.make({}))),
    Effect.filterOrFail(
      ({ reserverId }) => reserverId === lookup.userId,
      () => ReservationNotFound.make({})
    )
  );

// The Friendship is held until the insert commits: a removal racing it
// waits, then deletes the new Reservation along with the others.
const reserve = Effect.fn("Reservations.reserve")(function* reserve(
  deps: Deps,
  userId: string,
  wishId: string,
  comment: string | null
) {
  const wish = yield* friendWish(deps, { hold: true, userId, wishId });

  if (wish.archived) {
    return yield* Effect.fail(WishArchived.make({}));
  }

  const inserted = yield* deps.queries.insert({
    comment: kept(comment),
    userId,
    wishId,
  });

  const reservation = yield* Effect.fromOption(inserted, () =>
    WishAlreadyReserved.make({})
  );

  // A Secret Wish's creator learns another Friend reserved it; `leave` skips
  // the creator's own Reservation. The Owner never added one, so never hears.
  if (wish.addedById !== null) {
    yield* deps.notifications.leave({
      causedBy: userId,
      kind: "secret-wish-reserved",
      subjectId: wishId,
      userId: wish.addedById,
    });
  }

  return reservation;
});

const editComment = Effect.fn("Reservations.editComment")(function* editComment(
  deps: Deps,
  userId: string,
  wishId: string,
  comment: string | null
) {
  yield* reservedWish(deps, { userId, wishId });

  const updated = yield* deps.queries.updateComment({
    comment: kept(comment),
    userId,
    wishId,
  });

  return yield* Effect.fromOption(updated, () => ReservationNotFound.make({}));
});

const cancel = Effect.fn("Reservations.cancel")(function* cancel(
  deps: Deps,
  userId: string,
  wishId: string
) {
  // The reserver cancels it even after losing sight of its Wishlist.
  const wish = yield* reservedWish(deps, { sight: "reserver", userId, wishId });

  if (wish.archived) {
    return yield* Effect.fail(WishArchived.make({}));
  }

  return yield* deps.queries
    .remove({ userId, wishId })
    .pipe(
      Effect.flatMap(Effect.fromOption(() => ReservationNotFound.make({}))),
      Effect.asVoid
    );
});

// Only the trace of a deleted Wish or Wishlist is dismissed: a live
// Reservation is cancelled, and an archived one waits for a restore.
const dismiss = Effect.fn("Reservations.dismiss")(function* dismiss(
  { queries }: Deps,
  userId: string,
  wishId: string
) {
  const reservation = yield* queries
    .reservationOf({ userId, wishId })
    .pipe(
      Effect.flatMap(Effect.fromOption(() => ReservationNotFound.make({})))
    );

  if (!reservation.gone) {
    return yield* Effect.fail(ReservationStillLive.make({}));
  }

  return yield* queries.remove({ userId, wishId }).pipe(Effect.asVoid);
});

/**
 * A Friend's Reservations of the Wishes of their Friends. A Wish that is not
 * a Friend's live Wish is not found, whoever owns it; only the author of a
 * Reservation edits or cancels it.
 */
export class Reservations extends Context.Service<
  Reservations,
  {
    readonly reserve: (
      userId: string,
      wishId: string,
      comment: string | null
    ) => Effect.Effect<
      Reservation,
      | typeof WishNotFound.Type
      | typeof OwnWish.Type
      | typeof WishArchived.Type
      | typeof WishAlreadyReserved.Type
    >;
    readonly editComment: (
      userId: string,
      wishId: string,
      comment: string | null
    ) => Effect.Effect<
      Reservation,
      typeof WishNotFound.Type | typeof ReservationNotFound.Type
    >;
    readonly reserved: (
      userId: string
    ) => Effect.Effect<readonly (typeof ReservedGroup.Type)[]>;
    readonly dismiss: (
      userId: string,
      wishId: string
    ) => Effect.Effect<
      void,
      typeof ReservationNotFound.Type | typeof ReservationStillLive.Type
    >;
    readonly cancel: (
      userId: string,
      wishId: string
    ) => Effect.Effect<
      void,
      | typeof WishNotFound.Type
      | typeof ReservationNotFound.Type
      | typeof WishArchived.Type
    >;
  }
>()("@zenvie/server/wishlists/Reservations") {
  static readonly layer = Layer.effect(
    Reservations,
    Effect.gen(function* layer() {
      const deps = {
        friends: yield* Friends,
        notifications: yield* Notifications,
        queries: yield* makeReservationQueries,
      };

      const sql = yield* SqlClient.SqlClient;

      return Reservations.of({
        cancel: (userId, wishId) => cancel(deps, userId, wishId),
        dismiss: (userId, wishId) => dismiss(deps, userId, wishId),
        editComment: (userId, wishId, comment) =>
          editComment(deps, userId, wishId, comment),
        reserve: (userId, wishId, comment) =>
          reserve(deps, userId, wishId, comment).pipe(inTransaction(sql)),
        reserved: Effect.fn("Reservations.reserved")(function* reserved(
          userId: string
        ) {
          return groupByOwner(yield* deps.queries.reservedBy(userId));
        }),
      });
    })
  ).pipe(Layer.provide([Friends.layer, Notifications.layer]));
}
