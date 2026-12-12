import { Context, Effect, Layer, Option } from "effect";

import { FriendNotFound } from "@zenvie/contracts/friends/friend";
import type { FriendWishlistHeader } from "@zenvie/contracts/wishlists/friend-wishlist";

import { FeatureFlags } from "#/modules/feature-flags/index.ts";
import { Friends } from "#/modules/friends/index.ts";
import {
  friendSecretWish,
  friendWish,
} from "#/modules/wishlists/lib/friend-wish.ts";
import { makeFriendWishlistQueries } from "#/modules/wishlists/lib/friend-wishlist-queries.ts";
import { makeSeenContributions } from "#/modules/wishlists/lib/seen-contributions.ts";

const makeFriendWishlists = Effect.gen(function* makeFriendWishlists() {
  const queries = yield* makeFriendWishlistQueries;
  const friends = yield* Friends;
  const seenContributions = yield* makeSeenContributions;

  const ownerOf = (userId: string, handle: string) =>
    friends.friend(userId, handle).pipe(
      Effect.map(({ displayName, handle: ownerHandle, id, pictureUrl }) => ({
        displayName,
        handle: ownerHandle,
        id,
        pictureUrl,
      }))
    );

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

      const contributions = yield* seenContributions(
        [...wishes, ...secretWishes].flatMap(({ id, reserverId }) =>
          reserverId === null ? [] : [id]
        )
      );

      return {
        ...wishlist.value,
        secretWishes: secretWishes.map((wish) =>
          friendSecretWish(userId, wish, contributions)
        ),
        wishes: wishes.map((wish) => friendWish(userId, wish, contributions)),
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

export class FriendWishlists extends Context.Service<FriendWishlists>()(
  "@zenvie/server/wishlists/FriendWishlists",
  {
    make: makeFriendWishlists,
  }
) {
  static readonly layer = Layer.effect(
    FriendWishlists,
    makeFriendWishlists
  ).pipe(Layer.provide([FeatureFlags.layer, Friends.layer]));
}
