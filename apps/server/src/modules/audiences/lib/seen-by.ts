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

/**
 * Whether `viewer`, a Friend of the Owner, is in the Wishlist's Audience:
 * All Friends, or a Some naming them or one of their Circles. Only me, and a
 * Some naming nobody (ADR 0010), let no Friend in. `viewer` is an id, or a
 * column holding one.
 */
export const seenBy =
  (viewer: string | Expression<string>) => (eb: Wishlists) =>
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
