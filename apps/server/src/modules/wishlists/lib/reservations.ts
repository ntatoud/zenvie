import { Context, Effect, Layer } from "effect";
import { SqlClient } from "effect/sql";

import {
  ReservationNotFound,
  WishAlreadyReserved,
  WishArchived,
} from "@zenvie/contracts/wishlists/reservation";
import { ReservationStillLive } from "@zenvie/contracts/wishlists/reserved";
import type {
  ReservedGroup,
  ReservedWishState,
} from "@zenvie/contracts/wishlists/reserved";

import { inTransaction } from "#/modules/database/index.ts";
import { FeatureFlags } from "#/modules/feature-flags/index.ts";
import { Friends } from "#/modules/friends/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import {
  makeContributionQueries,
  makeContributorQueries,
  makeReservationQueries,
  tellEndedContributions,
} from "#/modules/reservations/index.ts";
import { makeWishPictureUrl } from "#/modules/wish-pictures/index.ts";
import {
  friendWish,
  kept,
  reservedWish,
} from "#/modules/wishlists/lib/friend-wish-lookup.ts";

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
          contribution: row.contributed
            ? {
                amount: row.contributionAmount,
                reserver: {
                  displayName: row.reserverDisplayName,
                  id: row.reserverId,
                },
              }
            : null,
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

type Queries = Effect.Success<typeof makeReservationQueries>;

interface Deps {
  readonly queries: Queries;
  readonly contributions: Effect.Success<typeof makeContributionQueries>;
  readonly contributors: Effect.Success<typeof makeContributorQueries>;
  readonly flags: FeatureFlags["Service"];
  readonly friends: Friends["Service"];
  readonly notifications: Notifications["Service"];
}

interface Reserving {
  readonly comment: string | null;
  readonly openToSharing?: boolean;
  readonly purchasePrice?: number | null;
}

// WARNING: hold the Friendship until the insert commits, so a racing removal deletes the new Reservation too.
const reserve = Effect.fn("Reservations.reserve")(function* reserve(
  deps: Deps,
  userId: string,
  wishId: string,
  { comment, openToSharing = false, purchasePrice = null }: Reserving
) {
  const wish = yield* friendWish(deps, { hold: true, userId, wishId });

  if (wish.archived) {
    return yield* Effect.fail(WishArchived.make({}));
  }

  const contributionsOn = yield* deps.flags.isEnabled("contributions");

  const inserted = yield* deps.queries.insert({
    comment: kept(comment),
    openToSharing: openToSharing && contributionsOn,
    purchasePrice: contributionsOn ? purchasePrice : null,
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
  const wish = yield* reservedWish(deps, {
    keptByReserver: true,
    userId,
    wishId,
  });

  if (wish.archived) {
    return yield* Effect.fail(WishArchived.make({}));
  }

  const ended = yield* deps.contributors.endingWithWish(wishId);

  yield* deps.queries
    .remove({ userId, wishId })
    .pipe(
      Effect.flatMap(Effect.fromOption(() => ReservationNotFound.make({})))
    );

  return yield* tellEndedContributions(deps.notifications, userId, ended);
});

const dismiss = Effect.fn("Reservations.dismiss")(function* dismiss(
  { contributors, notifications, queries }: Deps,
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

  const ended = yield* contributors.endingWithWish(wishId);

  yield* queries.remove({ userId, wishId });

  return yield* tellEndedContributions(notifications, userId, ended);
});

const makeReservations = Effect.gen(function* makeReservations() {
  const deps = {
    contributions: yield* makeContributionQueries,
    contributors: yield* makeContributorQueries,
    flags: yield* FeatureFlags,
    friends: yield* Friends,
    notifications: yield* Notifications,
    queries: yield* makeReservationQueries,
  };

  const sql = yield* SqlClient.SqlClient;
  const withPictureUrl = yield* makeWishPictureUrl;

  const pictureUrlOf = ({ pictureHash, wishId }: ReservedRow) =>
    withPictureUrl({ id: wishId, pictureHash }).pictureUrl;

  return {
    cancel: (userId: string, wishId: string) =>
      cancel(deps, userId, wishId).pipe(inTransaction(sql)),
    dismiss: (userId: string, wishId: string) =>
      dismiss(deps, userId, wishId).pipe(inTransaction(sql)),
    editComment: (userId: string, wishId: string, comment: string | null) =>
      editComment(deps, userId, wishId, comment),
    reserve: (userId: string, wishId: string, reserving: Reserving) =>
      reserve(deps, userId, wishId, reserving).pipe(inTransaction(sql)),
    reserved: Effect.fn("Reservations.reserved")(function* reserved(
      userId: string
    ) {
      const rows = yield* deps.queries.reservedBy({
        userId,
        withContributions: yield* deps.flags.isEnabled("contributions"),
      });

      return groupByOwner(rows, pictureUrlOf);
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
    Layer.provide([FeatureFlags.layer, Friends.layer, Notifications.layer])
  );
}
