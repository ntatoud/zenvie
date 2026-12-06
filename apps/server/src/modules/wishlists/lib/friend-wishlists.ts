import { Context, Effect, Layer, Option } from "effect";

import { FriendNotFound } from "@zenvie/contracts/friends/friend";
import type { FriendWishlistHeader } from "@zenvie/contracts/wishlists/friend-wishlist";

import { Friends } from "#/modules/friends/index.ts";
import {
  friendSecretWish,
  friendWish,
} from "#/modules/wishlists/lib/friend-wish.ts";
import { makeFriendWishlistQueries } from "#/modules/wishlists/lib/friend-wishlist-queries.ts";

const makeFriendWishlists = Effect.gen(function* makeFriendWishlists() {
  const queries = yield* makeFriendWishlistQueries;
  const friends = yield* Friends;

  const ownerOf = (userId: string, handle: string) =>
    friends.friend(userId, handle).pipe(
      Effect.map(({ displayName, handle: ownerHandle, id, pictureHash }) => ({
        displayName,
        handle: ownerHandle,
        id,
        pictureHash,
      }))
    );

  // The Wishlist with its Wishes as `userId` sees them, or null.
  const withWishes = Effect.fn("FriendWishlists.withWishes")(
    function* withWishes(
      userId: string,
      wishlist: Option.Option<typeof FriendWishlistHeader.Type>
    ) {
      if (Option.isNone(wishlist)) {
        return null;
      }

      const wishes = yield* queries.visibleWishesOf(wishlist.value.id);
      const secretWishes = yield* queries.secretWishesOf(wishlist.value.id);

      return {
        ...wishlist.value,
        secretWishes: secretWishes.map((wish) =>
          friendSecretWish(userId, wish)
        ),
        wishes: wishes.map((wish) => friendWish(userId, wish)),
      };
    }
  );

  const list = Effect.fn("FriendWishlists.list")(function* list(
    userId: string,
    handle: string
  ) {
    const owner = yield* ownerOf(userId, handle);

    return {
      owner,
      wishlists: yield* queries.liveWishlistsOf({
        ownerId: owner.id,
        viewerId: userId,
      }),
    };
  });

  const open = Effect.fn("FriendWishlists.open")(function* open(
    userId: string,
    handle: string,
    id: string
  ) {
    const owner = yield* ownerOf(userId, handle);

    const wishlist = yield* withWishes(
      userId,
      yield* queries.liveWishlistOf({
        id,
        ownerId: owner.id,
        viewerId: userId,
      })
    );

    if (wishlist === null) {
      return yield* Effect.fail(FriendNotFound.make({}));
    }

    return { owner, wishlist };
  });

  return { list, open };
});

/**
 * A Friend's Wishlists, as the caller sees them: only a Friend reads them, so
 * another User, the Owner included, is not found. So is a Wishlist that is
 * deleted, unknown, another Owner's or outside the caller's Audience, with the
 * same error: the caller cannot tell these cases apart.
 */
export class FriendWishlists extends Context.Service<FriendWishlists>()(
  "@zenvie/server/wishlists/FriendWishlists",
  {
    make: makeFriendWishlists,
  }
) {
  static readonly layer = Layer.effect(
    FriendWishlists,
    makeFriendWishlists
  ).pipe(Layer.provide(Friends.layer));
}
