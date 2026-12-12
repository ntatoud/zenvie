import { Context, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import {
  AlreadyContributing,
  ContributionNotFound,
  NotOpenToSharing,
  OwnReservation,
} from "@zenvie/contracts/wishlists/contribution";
import type { ContributionInput } from "@zenvie/contracts/wishlists/contribution";
import {
  ReservationNotFound,
  WishArchived,
} from "@zenvie/contracts/wishlists/reservation";

import { inTransaction } from "#/modules/database/index.ts";
import { Friends } from "#/modules/friends/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import {
  makeContributionQueries,
  makeReservationQueries,
} from "#/modules/reservations/index.ts";
import {
  friendWish,
  kept,
  reservedWish,
} from "#/modules/wishlists/lib/friend-wish-lookup.ts";
import type { LookupDeps } from "#/modules/wishlists/lib/friend-wish-lookup.ts";

type Input = typeof ContributionInput.Type;

interface Deps extends LookupDeps {
  readonly contributions: Effect.Success<typeof makeContributionQueries>;
  readonly notifications: Notifications["Service"];
}

const tellReserver = Effect.fn(function* tellReserver(
  { contributions, notifications }: Deps,
  kind: "contribution-added" | "contribution-withdrawn",
  userId: string,
  wishId: string
) {
  const { reserverId, ...details } = yield* contributions.contributedWish({
    userId,
    wishId,
  });

  yield* notifications.leave({
    causedBy: userId,
    details,
    kind,
    subjectId: wishId,
    userId: reserverId,
  });
});

const setSharing = Effect.fn("Contributions.setSharing")(function* setSharing(
  deps: Deps,
  userId: string,
  wishId: string,
  openToSharing: boolean
) {
  const wish = yield* reservedWish(deps, { userId, wishId });

  if (wish.archived) {
    return yield* Effect.fail(WishArchived.make({}));
  }

  const saved = yield* deps.contributions.setSharing({
    openToSharing,
    userId,
    wishId,
  });

  return yield* Effect.fromOption(saved, () => ReservationNotFound.make({}));
});

// WARNING: hold the Friendship and the Reservation until the insert commits, so a racing removal, cancel or close sees the new Contribution.
const contribute = Effect.fn("Contributions.contribute")(function* contribute(
  deps: Deps,
  userId: string,
  wishId: string,
  { amount, comment }: Input
) {
  const wish = yield* friendWish(deps, { hold: true, userId, wishId });

  if (wish.archived) {
    return yield* Effect.fail(WishArchived.make({}));
  }

  const reservation = yield* deps.contributions
    .heldReservation(wishId)
    .pipe(Effect.flatMap(Effect.fromOption(() => NotOpenToSharing.make({}))));

  if (reservation.reserverId === userId) {
    return yield* Effect.fail(OwnReservation.make({}));
  }

  if (!reservation.openToSharing) {
    return yield* Effect.fail(NotOpenToSharing.make({}));
  }

  const contribution = yield* deps.contributions
    .insert({ amount, comment: kept(comment), userId, wishId })
    .pipe(
      Effect.flatMap(Effect.fromOption(() => AlreadyContributing.make({})))
    );

  yield* tellReserver(deps, "contribution-added", userId, wishId);

  return contribution;
});

const edit = Effect.fn("Contributions.edit")(function* edit(
  deps: Deps,
  userId: string,
  wishId: string,
  { amount, comment }: Input
) {
  yield* friendWish(deps, { userId, wishId }).pipe(
    Effect.catchTag("OwnWish", () => Effect.fail(ContributionNotFound.make({})))
  );

  const updated = yield* deps.contributions.update({
    amount,
    comment: kept(comment),
    userId,
    wishId,
  });

  return yield* Effect.fromOption(updated, () => ContributionNotFound.make({}));
});

const withdraw = Effect.fn("Contributions.withdraw")(function* withdraw(
  deps: Deps,
  userId: string,
  wishId: string
) {
  yield* deps.contributions
    .contributionOf({ userId, wishId })
    .pipe(
      Effect.flatMap(Effect.fromOption(() => ContributionNotFound.make({})))
    );

  const live = yield* deps.queries.liveWish({ userId, wishId });

  if (Option.isSome(live) && live.value.archived) {
    return yield* Effect.fail(WishArchived.make({}));
  }

  yield* deps.contributions
    .remove({ userId, wishId })
    .pipe(
      Effect.flatMap(Effect.fromOption(() => ContributionNotFound.make({})))
    );

  return yield* tellReserver(deps, "contribution-withdrawn", userId, wishId);
});

const makeContributions = Effect.gen(function* makeContributions() {
  const deps = {
    contributions: yield* makeContributionQueries,
    friends: yield* Friends,
    notifications: yield* Notifications,
    queries: yield* makeReservationQueries,
  };

  const sql = yield* SqlClient.SqlClient;

  return {
    contribute: (userId: string, wishId: string, input: Input) =>
      contribute(deps, userId, wishId, input).pipe(inTransaction(sql)),
    edit: (userId: string, wishId: string, input: Input) =>
      edit(deps, userId, wishId, input),
    setSharing: (userId: string, wishId: string, openToSharing: boolean) =>
      setSharing(deps, userId, wishId, openToSharing),
    withdraw: (userId: string, wishId: string) =>
      withdraw(deps, userId, wishId).pipe(inTransaction(sql)),
  };
});

/** Contributions to a Reservation open to sharing, and its sharing. */
export class Contributions extends Context.Service<Contributions>()(
  "@zenvie/server/wishlists/Contributions",
  {
    make: makeContributions,
  }
) {
  static readonly layer = Layer.effect(Contributions, makeContributions).pipe(
    Layer.provide([Friends.layer, Notifications.layer])
  );
}
