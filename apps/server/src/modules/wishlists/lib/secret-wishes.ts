import { Context, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import { FriendNotFound } from "@zenvie/contracts/friends/friend";
import { SecretWishReserved } from "@zenvie/contracts/wishlists/secret-wish";
import type { SecretWishInput } from "@zenvie/contracts/wishlists/secret-wish";
import { WishNotFound } from "@zenvie/contracts/wishlists/wish";

import { inTransaction } from "#/modules/database/index.ts";
import { FeatureFlags } from "#/modules/feature-flags/index.ts";
import { Friends } from "#/modules/friends/index.ts";
import { Notifications } from "#/modules/notifications/index.ts";
import {
  makeContributorQueries,
  tellEndedContributions,
} from "#/modules/reservations/index.ts";
import { WishPictures } from "#/modules/wish-pictures/index.ts";
import { friendSecretWish } from "#/modules/wishlists/lib/friend-wish.ts";
import { makeFriendWishlistQueries } from "#/modules/wishlists/lib/friend-wishlist-queries.ts";
import { makeSecretWishQueries } from "#/modules/wishlists/lib/secret-wish-queries.ts";
import { makeSeenContributions } from "#/modules/wishlists/lib/seen-contributions.ts";

type Input = typeof SecretWishInput.Type;

const makeSecretWishes = Effect.gen(function* makeSecretWishes() {
  const queries = yield* makeSecretWishQueries;
  const wishlists = yield* makeFriendWishlistQueries;
  const friends = yield* Friends;
  const sql = yield* SqlClient.SqlClient;
  const pictures = yield* WishPictures;
  const contributors = yield* makeContributorQueries;
  const notifications = yield* Notifications;

  const seenContributions = yield* makeSeenContributions;

  const read = Effect.fn(function* read(userId: string, wishId: string) {
    const row = yield* queries.secretWish(wishId);

    return friendSecretWish(
      userId,
      row,
      yield* seenContributions(row.reserverId === null ? [] : [wishId])
    );
  });

  // WARNING: hold the Friendship until the inserts commit, so a racing removal finds the new Secret Wish.
  const add = Effect.fn("SecretWishes.add")(function* add(
    userId: string,
    handle: string,
    wishlistId: string,
    { reserve = true, ...content }: Input
  ) {
    const owner = yield* friends.friend(userId, handle);

    const seen =
      (yield* friends.holdFriendship(userId, owner.id)) &&
      Option.isSome(
        yield* wishlists.liveWishlistOf({
          id: wishlistId,
          ownerId: owner.id,
          viewerId: userId,
        })
      );

    if (!seen) {
      return yield* Effect.fail(FriendNotFound.make({}));
    }

    const wishId = yield* queries.insert(content, wishlistId, userId);

    if (reserve) {
      yield* queries.reserve({ userId, wishId });
    }

    return yield* read(userId, wishId);
  }, inTransaction(sql));

  const ownSecretWish = Effect.fn("SecretWishes.ownSecretWish")(
    function* ownSecretWish(userId: string, wishId: string, locked: boolean) {
      const wish = yield* queries.addedBy({ userId, wishId }, locked);

      if (Option.isNone(wish) || !wish.value.seen) {
        return yield* Effect.fail(WishNotFound.make({}));
      }

      return wish.value;
    }
  );

  const edit = Effect.fn("SecretWishes.edit")(function* edit(
    userId: string,
    wishId: string,
    { reserve: _ignored, ...content }: Input
  ) {
    yield* ownSecretWish(userId, wishId, false);

    const updated = yield* queries.update({ userId, wishId }, content);

    if (Option.isNone(updated)) {
      return yield* Effect.fail(WishNotFound.make({}));
    }

    return yield* read(userId, wishId);
  });

  // WARNING: lock the row first, so a racing Reservation either commits before the delete or finds it deleted.
  const remove = Effect.fn("SecretWishes.delete")(function* remove(
    userId: string,
    wishId: string
  ) {
    yield* ownSecretWish(userId, wishId, true);

    const reserver = yield* queries.reserverOf(wishId);

    if (Option.isSome(reserver) && reserver.value.userId !== userId) {
      return yield* Effect.fail(SecretWishReserved.make({}));
    }

    const ended = yield* contributors.endingWithWish(wishId);

    yield* queries.softDelete({ userId, wishId });
    yield* tellEndedContributions(notifications, userId, ended);

    return yield* pictures.drop(wishId);
  }, inTransaction(sql));

  return {
    add,
    delete: (userId: string, wishId: string) =>
      remove(userId, wishId).pipe(pictures.deleteAfter(wishId)),
    edit,
  };
});

export class SecretWishes extends Context.Service<SecretWishes>()(
  "@zenvie/server/wishlists/SecretWishes",
  {
    make: makeSecretWishes,
  }
) {
  static readonly layer = Layer.effect(SecretWishes, makeSecretWishes).pipe(
    Layer.provide([
      FeatureFlags.layer,
      Friends.layer,
      Notifications.layer,
      WishPictures.layer,
    ])
  );
}
