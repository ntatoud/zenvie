import { Context, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import { FriendNotFound } from "@zenvie/contracts/friends/friend";
import type { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { SecretWishReserved } from "@zenvie/contracts/wishlists/secret-wish";
import type { SecretWishInput } from "@zenvie/contracts/wishlists/secret-wish";
import { WishNotFound } from "@zenvie/contracts/wishlists/wish";

import { inTransaction } from "#/modules/database/index.ts";
import { Friends } from "#/modules/friends/index.ts";
import { friendSecretWish } from "#/modules/wishlists/lib/friend-wish.ts";
import { makeFriendWishlistQueries } from "#/modules/wishlists/lib/friend-wishlist-queries.ts";
import { makeSecretWishQueries } from "#/modules/wishlists/lib/secret-wish-queries.ts";

type Input = typeof SecretWishInput.Type;

type Secret = typeof FriendSecretWish.Type;

type WishMissing = typeof WishNotFound.Type;

/**
 * The Secret Wishes Friends add to an Owner's Wishlists. A Friend adds one to
 * a Wishlist they see; only its creator edits or deletes it, while they still
 * see its Wishlist. Anything else, the Owner's every call included, is not
 * found: the Owner never learns one exists.
 */
export class SecretWishes extends Context.Service<
  SecretWishes,
  {
    readonly add: (
      userId: string,
      handle: string,
      wishlistId: string,
      input: Input
    ) => Effect.Effect<Secret, typeof FriendNotFound.Type>;
    readonly edit: (
      userId: string,
      wishId: string,
      input: Input
    ) => Effect.Effect<Secret, WishMissing>;
    readonly delete: (
      userId: string,
      wishId: string
    ) => Effect.Effect<void, WishMissing | typeof SecretWishReserved.Type>;
  }
>()("@zenvie/server/wishlists/SecretWishes") {
  static readonly layer = Layer.effect(
    SecretWishes,
    Effect.gen(function* layer() {
      const queries = yield* makeSecretWishQueries;
      const wishlists = yield* makeFriendWishlistQueries;
      const friends = yield* Friends;
      const sql = yield* SqlClient.SqlClient;

      const read = (userId: string, wishId: string) =>
        queries
          .secretWish(wishId)
          .pipe(Effect.map((row) => friendSecretWish(userId, row)));

      // The Friendship is held until the inserts commit: a removal racing it
      // waits, then finds the new Secret Wish.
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

      // The caller's own Secret Wish on a Wishlist they still see, of a
      // Friend; any other is not found.
      const ownSecretWish = Effect.fn("SecretWishes.ownSecretWish")(
        function* ownSecretWish(
          userId: string,
          wishId: string,
          locked: boolean
        ) {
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

      // The row is locked first: a Reservation racing the delete either
      // commits before it, and refuses it, or waits and finds it deleted.
      const remove = Effect.fn("SecretWishes.delete")(function* remove(
        userId: string,
        wishId: string
      ) {
        yield* ownSecretWish(userId, wishId, true);

        const reserver = yield* queries.reserverOf(wishId);

        if (Option.isSome(reserver) && reserver.value.userId !== userId) {
          return yield* Effect.fail(SecretWishReserved.make({}));
        }

        return yield* queries.softDelete({ userId, wishId });
      }, inTransaction(sql));

      return SecretWishes.of({ add, delete: remove, edit });
    })
  ).pipe(Layer.provide(Friends.layer));
}
