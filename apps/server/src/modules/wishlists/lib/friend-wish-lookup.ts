import { Effect } from "effect";

import {
  OwnWish,
  ReservationNotFound,
} from "@zenvie/contracts/wishlists/reservation";
import { WishNotFound } from "@zenvie/contracts/wishlists/wish";

import type { Friends } from "#/modules/friends/index.ts";
import type { makeReservationQueries } from "#/modules/reservations/index.ts";

type Queries = Effect.Success<typeof makeReservationQueries>;

export interface LookupDeps {
  readonly queries: Pick<Queries, "liveWish">;
  readonly friends: Friends["Service"];
}

interface Lookup {
  readonly userId: string;
  readonly wishId: string;
  readonly hold?: boolean;
  readonly keptByReserver?: boolean;
}

/** A comment as kept: an empty one is none. */
export const kept = (comment: string | null) =>
  comment === null || comment === "" ? null : comment;

/**
 * A live Wish of a Friend the caller sees: `hold` keeps the Friendship until
 * the transaction commits; `keptByReserver` lets the User who reserved it
 * reach it once its Wishlist's Audience leaves them out.
 */
export const friendWish = Effect.fn(function* friendWish(
  { friends, queries }: LookupDeps,
  { hold = false, keptByReserver = false, userId, wishId }: Lookup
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

  if (!(wish.seen || (keptByReserver && wish.reserverId === userId))) {
    return yield* Effect.fail(WishNotFound.make({}));
  }

  return wish;
});

/** A live Wish of a Friend the caller reserved; their own Wish is not found. */
export const reservedWish = (deps: LookupDeps, lookup: Lookup) =>
  friendWish(deps, lookup).pipe(
    Effect.catchTag("OwnWish", () => Effect.fail(WishNotFound.make({}))),
    Effect.filterOrFail(
      ({ reserverId }) => reserverId === lookup.userId,
      () => ReservationNotFound.make({})
    )
  );
