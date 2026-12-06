import { expressionBuilder } from "kysely";
import type { Expression, ExpressionBuilder, Kysely } from "kysely";

import type { db } from "#/modules/database/index.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

type Wishlists = ExpressionBuilder<Tables, "wishlists">;

/** The Circles a Wishlist's Some names. */
export const circleRows = (eb: Wishlists) =>
  eb
    .selectFrom("wishlistAudienceCircles")
    .whereRef("wishlistAudienceCircles.wishlistId", "=", "wishlists.id");

/** The Friends a Wishlist's Some names. */
export const friendRows = (eb: Wishlists) =>
  eb
    .selectFrom("wishlistAudienceFriends")
    .whereRef("wishlistAudienceFriends.wishlistId", "=", "wishlists.id");

type Id = string | Expression<string>;

/**
 * Whether the Users `one` and `other` are Friends, either way round. Each is
 * an id, or a column holding one.
 */
export const areFriends = (one: Id, other: Id) => {
  const eb = expressionBuilder<Tables>();

  return eb.exists(
    eb
      .selectFrom("friendships")
      .select("friendships.firstUserId")
      .where((friendship) =>
        friendship.or([
          friendship.and([
            friendship("friendships.firstUserId", "=", one),
            friendship("friendships.secondUserId", "=", other),
          ]),
          friendship.and([
            friendship("friendships.firstUserId", "=", other),
            friendship("friendships.secondUserId", "=", one),
          ]),
        ])
      )
  );
};

/**
 * Whether `viewer`, a Friend of the Owner, is in the Wishlist's Audience:
 * All Friends, or a Some naming them or one of their Circles. Only me, and a
 * Some naming nobody (ADR 0010), let no Friend in. `viewer` is an id, or a
 * column holding one.
 */
export const seenBy = (viewer: Id) => (eb: Wishlists) =>
  eb.or([
    eb("wishlists.audience", "=", "all-friends"),
    eb.and([
      eb("wishlists.audience", "=", "some"),
      eb.or([
        eb.exists(
          friendRows(eb)
            .select("friendId")
            .where("wishlistAudienceFriends.friendId", "=", viewer)
        ),
        eb.exists(
          circleRows(eb)
            .innerJoin(
              "circleMembers",
              "circleMembers.circleId",
              "wishlistAudienceCircles.circleId"
            )
            .select("circleMembers.friendId")
            .where("circleMembers.friendId", "=", viewer)
        ),
      ]),
    ]),
  ]);

/**
 * Whether `viewer` sees the Wishlist: a Friend of its Owner, and in its
 * Audience. `viewer` is an id, or a column holding one.
 */
export const friendSees = (viewer: Id) => (eb: Wishlists) =>
  eb.and([areFriends(viewer, eb.ref("wishlists.ownerId")), seenBy(viewer)(eb)]);
