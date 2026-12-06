import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";
import type { ExpressionBuilder, Kysely } from "kysely";
import { jsonBuildObject } from "kysely/helpers/postgres";

import { executor } from "@zenvie/effect-kysely/kysely";

import {
  circleRows,
  friendRows,
  seenBy,
} from "#/modules/audiences/lib/friend-sees.ts";
import { countColumn, db, makeCountRows } from "#/modules/database/index.ts";

type Tables = typeof db extends Kysely<infer Schema> ? Schema : never;

type Wishlists = ExpressionBuilder<Tables, "wishlists">;

/**
 * How many Friends a Some lets in: those it names and the members of its
 * Circles, each once. A member of a Circle is always a Friend of its Owner.
 */
const friendCount = (eb: Wishlists) =>
  eb
    .selectFrom(
      friendRows(eb)
        .select("friendId")
        .union(
          circleRows(eb)
            .innerJoin(
              "circleMembers",
              "circleMembers.circleId",
              "wishlistAudienceCircles.circleId"
            )
            .select("circleMembers.friendId")
        )
        .as("reached")
    )
    .select(countColumn);

const noIds = (eb: Wishlists) => eb.cast<string[]>(eb.val("[]"), "json");

/**
 * The Audience of a Wishlist, as the Owner reads it: ids sorted, and for a
 * Some how many Friends it lets in. A Some that names nobody, as two racing
 * deletes can leave it (ADR 0010), reads as Only me.
 */
export const audienceColumn = (eb: Wishlists) =>
  eb
    .case()
    .when("wishlists.audience", "<>", "some")
    .then(jsonBuildObject({ kind: eb.ref("wishlists.audience") }))
    .when(
      eb.or([
        eb.exists(circleRows(eb).select("circleId")),
        eb.exists(friendRows(eb).select("friendId")),
      ])
    )
    .then(
      jsonBuildObject({
        circleIds: eb.fn.coalesce(
          circleRows(eb).select((inner) =>
            inner.fn
              .agg<string[]>("json_agg", ["circleId"])
              .orderBy("circleId")
              .as("ids")
          ),
          noIds(eb)
        ),
        friendCount: friendCount(eb),
        friendIds: eb.fn.coalesce(
          friendRows(eb).select((inner) =>
            inner.fn
              .agg<string[]>("json_agg", ["friendId"])
              .orderBy("friendId")
              .as("ids")
          ),
          noIds(eb)
        ),
        kind: sql.lit("some"),
      })
    )
    .else(jsonBuildObject({ kind: sql.lit("only-me") }))
    .end()
    .as("audience");

/** All a Friend learns of a Wishlist's Audience: whether it is All Friends. */
export const sharedWithAllFriendsColumn = (eb: Wishlists) =>
  eb("wishlists.audience", "=", "all-friends").as("sharedWithAllFriends");

// `in ()` is no valid SQL: naming none holds none.
const zeroWhenEmpty = (
  ids: readonly string[],
  count: () => Effect.Effect<number>
) => (ids.length === 0 ? Effect.succeed(0) : count());

/** The Wishlist `id` of `ownerId`. */
const OwnedWishlist = Schema.Struct({
  id: Schema.String,
  ownerId: Schema.String,
});

const Members = Schema.Struct({
  circleIds: Schema.Array(Schema.String),
  friendIds: Schema.Array(Schema.String),
  wishlistId: Schema.String,
});

/**
 * The queries of the Circles and Friends a Some names. `countLocked*` lock what they
 * count `for share`: a delete of a Circle, or an end of a Friendship, waits
 * for the transaction that named it, then takes it out of the Audience.
 */
export const makeAudienceQueries = Effect.gen(function* makeAudienceQueries() {
  const execute = yield* executor;
  const countRows = yield* makeCountRows;

  // `for update`: what deletes these rows (a Circle's delete, a Friendship's
  // end) waits for the change of Audience that clears them, or the other way.
  const lockRows = SqlSchema.void({
    Request: Schema.String,
    execute: (wishlistId) =>
      execute(
        db
          .selectFrom("wishlistAudienceCircles")
          .select("circleId")
          .where("wishlistId", "=", wishlistId)
          .forUpdate()
      ).pipe(
        Effect.andThen(
          execute(
            db
              .selectFrom("wishlistAudienceFriends")
              .select("friendId")
              .where("wishlistId", "=", wishlistId)
              .forUpdate()
          )
        )
      ),
  });

  const clear = SqlSchema.void({
    Request: Schema.String,
    execute: (wishlistId) =>
      execute(
        db
          .deleteFrom("wishlistAudienceCircles")
          .where("wishlistId", "=", wishlistId)
      ).pipe(
        Effect.andThen(
          execute(
            db
              .deleteFrom("wishlistAudienceFriends")
              .where("wishlistId", "=", wishlistId)
          )
        )
      ),
  });

  const insertCircles = SqlSchema.void({
    Request: Members,
    execute: ({ circleIds, wishlistId }) =>
      execute(
        db
          .insertInto("wishlistAudienceCircles")
          .values(circleIds.map((circleId) => ({ circleId, wishlistId })))
      ),
  });

  const insertFriends = SqlSchema.void({
    Request: Members,
    execute: ({ friendIds, wishlistId }) =>
      execute(
        db
          .insertInto("wishlistAudienceFriends")
          .values(friendIds.map((friendId) => ({ friendId, wishlistId })))
      ),
  });

  // Each side of a Friendship, the Owner on the other: the Friend, when the
  // Wishlist's Audience lets them in. The row is the Friendship, so only the
  // Audience half is checked.
  const viewersOf = SqlSchema.findAll({
    Request: OwnedWishlist,
    Result: Schema.Struct({ friendId: Schema.String }),
    execute: ({ id, ownerId }) => {
      const seeing = (friend: "firstUserId" | "secondUserId") =>
        db
          .selectFrom("friendships")
          .select(`friendships.${friend} as friendId`)
          .where((eb) =>
            eb.exists(
              eb
                .selectFrom("wishlists")
                .select("wishlists.id")
                .where("wishlists.id", "=", id)
                .where(seenBy(eb.ref(`friendships.${friend}`)))
            )
          );

      return execute(
        seeing("secondUserId")
          .where("friendships.firstUserId", "=", ownerId)
          .union(
            seeing("firstUserId").where(
              "friendships.secondUserId",
              "=",
              ownerId
            )
          )
      );
    },
  });

  return {
    /** How many of `ids` are Circles of `ownerId`, each locked. */
    countLockedCircles: (ownerId: string, ids: readonly string[]) =>
      zeroWhenEmpty(ids, () =>
        countRows(
          db
            .selectFrom(
              db
                .selectFrom("circles")
                .select("id")
                .where("ownerId", "=", ownerId)
                .where("id", "in", ids)
                .forShare()
                .as("held")
            )
            .select(countColumn)
        )
      ),
    /** How many of `ids` are Friends of `ownerId`, each Friendship locked. */
    countLockedFriends: (ownerId: string, ids: readonly string[]) =>
      zeroWhenEmpty(ids, () =>
        countRows(
          db
            .selectFrom(
              db
                .selectFrom("friendships")
                .select("firstUserId")
                .where((eb) =>
                  eb.or([
                    eb.and([
                      eb("firstUserId", "=", ownerId),
                      eb("secondUserId", "in", ids),
                    ]),
                    eb.and([
                      eb("secondUserId", "=", ownerId),
                      eb("firstUserId", "in", ids),
                    ]),
                  ])
                )
                .forShare()
                .as("held")
            )
            .select(countColumn)
        )
      ),
    /** Locks the rows naming the Wishlist's current Circles and Friends. */
    lockRows: (wishlistId: string) => lockRows(wishlistId).pipe(Effect.orDie),
    /** Makes `members` the only Circles and Friends the Wishlist names. */
    replace: (members: typeof Members.Type) =>
      Effect.gen(function* replace() {
        yield* clear(members.wishlistId);

        if (members.circleIds.length > 0) {
          yield* insertCircles(members);
        }

        if (members.friendIds.length > 0) {
          yield* insertFriends(members);
        }
      }).pipe(Effect.orDie),
    /** The ids of the Owner's Friends the Wishlist's Audience lets in. */
    viewersOf: (wishlist: typeof OwnedWishlist.Type) =>
      viewersOf(wishlist).pipe(
        Effect.map((rows) => rows.map(({ friendId }) => friendId)),
        Effect.orDie
      ),
  };
});
