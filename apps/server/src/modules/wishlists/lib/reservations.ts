import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import {
  OwnWish,
  ReservationNotFound,
  WishAlreadyReserved,
  WishArchived,
} from "@zenvie/contracts/wishlists/reservation";
import { ReservationStillLive } from "@zenvie/contracts/wishlists/reserved";
import type {
  ReservedGroup,
  ReservedWishState,
} from "@zenvie/contracts/wishlists/reserved";
import { WishNotFound } from "@zenvie/contracts/wishlists/wish";

import { inTransaction } from "#/modules/database/index.ts";
import { Friends } from "#/modules/friends/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import { makeReservationQueries } from "#/modules/reservations/index.ts";
import { makeWishPictureUrl } from "#/modules/wishlists/lib/wish-picture-url.ts";

type State = typeof ReservedWishState.Type;

type ReservedRow = Effect.Success<
  ReturnType<Effect.Success<typeof makeReservationQueries>["reservedBy"]>
>[number];

const stateOf = ({
  archiveReason,
  wishDeleted,
  wishlistDeleted,
}: ReservedRow) => {
  if (wishDeleted) {
    return { _tag: "WishDeleted" } satisfies State;
  }

  if (wishlistDeleted) {
    return { _tag: "WishlistDeleted" } satisfies State;
  }

  return archiveReason === null
    ? ({ _tag: "Active" } satisfies State)
    : ({ _tag: "Archived", reason: archiveReason } satisfies State);
};

const groupByOwner = (
  rows: readonly ReservedRow[],
  pictureUrlOf: (row: ReservedRow) => string | null
) => {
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
          pictureUrl: pictureUrlOf(row),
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

const kept = (comment: string | null) =>
  comment === null || comment === "" ? null : comment;

type Queries = Effect.Success<typeof makeReservationQueries>;

interface Deps {
  readonly queries: Queries;
  readonly friends: Friends["Service"];
  readonly notifications: Notifications["Service"];
}

type Sight = "audience" | "reserver";

interface Lookup {
  readonly userId: string;
  readonly wishId: string;
  readonly hold?: boolean;
  readonly sight?: Sight;
}

const friendWish = Effect.fn(function* friendWish(
  { friends, queries }: Deps,
  { hold = false, sight = "audience", userId, wishId }: Lookup
) {
  const wish = yield* queries
    .liveWish({ userId, wishId })
    .pipe(Effect.flatMap(Effect.fromOption(() => WishNotFound.make({}))));

  if (wish.ownerId === userId) {
    return yield* Effect.fail(
      wish.secret ? WishNotFound.make({}) : OwnWish.make({})
    );
  }

  const friend = hold
    ? yield* friends.holdFriendship(userId, wish.ownerId)
    : wish.friend;

  if (!friend) {
    return yield* Effect.fail(WishNotFound.make({}));
  }

  const keptByReserver = sight === "reserver" && wish.reserverId === userId;

  if (!(wish.seen || keptByReserver)) {
    return yield* Effect.fail(WishNotFound.make({}));
  }

  return wish;
});

const reservedWish = (deps: Deps, lookup: Lookup) =>
  friendWish(deps, lookup).pipe(
    Effect.catchTag("OwnWish", () => Effect.fail(WishNotFound.make({}))),
    Effect.filterOrFail(
      ({ reserverId }) => reserverId === lookup.userId,
      () => ReservationNotFound.make({})
    )
  );

// WARNING: hold the Friendship until the insert commits, so a racing removal deletes the new Reservation too.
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

const makeReservations = Effect.gen(function* makeReservations() {
  const deps = {
    friends: yield* Friends,
    notifications: yield* Notifications,
    queries: yield* makeReservationQueries,
  };

  const sql = yield* SqlClient.SqlClient;
  const withPictureUrl = yield* makeWishPictureUrl;

  const pictureUrlOf = ({ pictureHash, wishId }: ReservedRow) =>
    withPictureUrl({ id: wishId, pictureHash }).pictureUrl;

  return {
    cancel: (userId: string, wishId: string) => cancel(deps, userId, wishId),
    dismiss: (userId: string, wishId: string) => dismiss(deps, userId, wishId),
    editComment: (userId: string, wishId: string, comment: string | null) =>
      editComment(deps, userId, wishId, comment),
    reserve: (userId: string, wishId: string, comment: string | null) =>
      reserve(deps, userId, wishId, comment).pipe(inTransaction(sql)),
    reserved: Effect.fn("Reservations.reserved")(function* reserved(
      userId: string
    ) {
      return groupByOwner(yield* deps.queries.reservedBy(userId), pictureUrlOf);
    }),
  };
});

export class Reservations extends Context.Service<Reservations>()(
  "@zenvie/server/wishlists/Reservations",
  {
    make: makeReservations,
  }
) {
  static readonly layer = Layer.effect(Reservations, makeReservations).pipe(
    Layer.provide([Friends.layer, Notifications.layer])
  );
}
