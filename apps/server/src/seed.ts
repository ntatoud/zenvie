import { Effect } from "effect";

import { executor } from "@zenvie/effect-kysely/kysely";

import { seedDevUsers } from "#/modules/auth/index.ts";
import { db } from "#/modules/database/index.ts";
import { seedReleaseFlags } from "#/modules/feature-flags/index.ts";
import { seedProfilePictures } from "#/modules/profile-pictures/index.ts";
import { CIRCLES, FRIENDSHIPS, NOTIFICATIONS, WISHLISTS } from "#/seed-data.ts";
import type {
  SeedAudience,
  SeedHandle,
  SeedWish,
  SeedWishlist,
} from "#/seed-data.ts";

/** The first row, which the seed just wrote or found: none is a defect. */
const first = <A>(rows: readonly A[], what: string) => {
  const [row] = rows;

  return row === undefined
    ? Effect.die(new Error(`Seed: no ${what}`))
    : Effect.succeed(row);
};

const found = <A>(value: A | undefined, what: string) =>
  value === undefined
    ? Effect.die(new Error(`Seed: no ${what}`))
    : Effect.succeed(value);

const DAY_MS = 86_400_000;

/** `YYYY-MM-DD`, the date part of an ISO timestamp. */
const ISO_DATE_LENGTH = 10;

/** The UTC calendar date `days` from today. */
const inDays = (days: number): string =>
  new Date(Date.now() + days * DAY_MS).toISOString().slice(0, ISO_DATE_LENGTH);

/** Every dev User's id, by Handle. */
const userIds = Effect.gen(function* userIds() {
  const execute = yield* executor;

  const rows = yield* execute(db.selectFrom("users").select(["id", "handle"]));

  const ids = new Map(rows.map(({ handle, id }) => [handle, id]));

  return (handle: SeedHandle) => found(ids.get(handle), `dev User ${handle}`);
});

type IdOf = Effect.Success<typeof userIds>;

const seedFriendships = Effect.fn(function* seedFriendships(idOf: IdOf) {
  const execute = yield* executor;

  for (const [a, b] of FRIENDSHIPS) {
    const aId = yield* idOf(a);
    const bId = yield* idOf(b);

    // `friendships_ordered_pair`: the smaller id first.
    const [firstUserId, secondUserId] = aId < bId ? [aId, bId] : [bId, aId];

    yield* execute(
      db
        .insertInto("friendships")
        .values({ firstUserId, secondUserId })
        .onConflict((conflict) =>
          conflict.columns(["firstUserId", "secondUserId"]).doNothing()
        )
    );
  }
});

const HOUR_MS = 3_600_000;

/** The Notifications; one already there about the same Friend is kept. */
const seedNotifications = Effect.fn(function* seedNotifications(idOf: IdOf) {
  const execute = yield* executor;

  for (const { friend, hoursAgo, read = false, user } of NOTIFICATIONS) {
    const userId = yield* idOf(user);
    const subjectId = yield* idOf(friend);
    const at = new Date(Date.now() - hoursAgo * HOUR_MS);

    const existing = yield* execute(
      db
        .selectFrom("notifications")
        .select("id")
        .where("userId", "=", userId)
        .where("kind", "=", "new-friend")
        .where("subjectId", "=", subjectId)
    );

    if (existing.length === 0) {
      yield* execute(
        db.insertInto("notifications").values({
          kind: "new-friend",
          readAt: read ? at : null,
          subjectId,
          updatedAt: at,
          userId,
        })
      );
    }
  }
});

/** The Circles, a Circle already there kept with its members; their ids by Owner and name. */
const seedCircles = Effect.fn(function* seedCircles(idOf: IdOf) {
  const execute = yield* executor;
  const ids = new Map<string, string>();

  for (const { owner, name, members } of CIRCLES) {
    const ownerId = yield* idOf(owner);

    const existing = yield* execute(
      db
        .selectFrom("circles")
        .select("id")
        .where("ownerId", "=", ownerId)
        .where("name", "=", name)
    );

    if (existing.length > 0) {
      ids.set(`${owner}/${name}`, (yield* first(existing, name)).id);
      continue;
    }

    const circle = yield* first(
      yield* execute(
        db.insertInto("circles").values({ name, ownerId }).returning("id")
      ),
      `Circle ${name} of ${owner}`
    );

    ids.set(`${owner}/${name}`, circle.id);

    for (const member of members) {
      yield* execute(
        db
          .insertInto("circleMembers")
          .values({ circleId: circle.id, friendId: yield* idOf(member) })
      );
    }
  }

  return (owner: SeedHandle, name: string) =>
    found(ids.get(`${owner}/${name}`), `Circle ${name} of ${owner}`);
});

type CircleIdOf = Effect.Success<ReturnType<typeof seedCircles>>;

const seedAudience = Effect.fn(function* seedAudience(
  ids: { readonly idOf: IdOf; readonly circleIdOf: CircleIdOf },
  wishlistId: string,
  owner: SeedHandle,
  audience: SeedAudience
) {
  if (audience.kind !== "some") {
    return;
  }

  const execute = yield* executor;

  for (const name of audience.circles ?? []) {
    const circleId = yield* ids.circleIdOf(owner, name);

    yield* execute(
      db.insertInto("wishlistAudienceCircles").values({ circleId, wishlistId })
    );
  }

  for (const friend of audience.friends ?? []) {
    const friendId = yield* ids.idOf(friend);

    yield* execute(
      db.insertInto("wishlistAudienceFriends").values({ friendId, wishlistId })
    );
  }
});

/**
 * The Reservation of a Wish, and as the app does, the Notification another
 * Friend's Reservation of a Secret Wish leaves its creator.
 */
const seedReservation = Effect.fn(function* seedReservation(
  wishId: string,
  wish: SeedWish,
  addedById: string | null,
  reserverId: string
) {
  const execute = yield* executor;

  yield* execute(
    db.insertInto("reservations").values({
      comment: wish.comment ?? null,
      userId: reserverId,
      wishId,
    })
  );

  // As Notifications.leave: none when the Secret Wish's creator reserves it.
  if (addedById !== null && addedById !== reserverId) {
    yield* execute(
      db.insertInto("notifications").values({
        kind: "secret-wish-reserved",
        subjectId: wishId,
        userId: addedById,
      })
    );
  }
});

/** A Wish, a Secret one when `addedById` is set, and its Reservation. */
const seedWish = Effect.fn(function* seedWish(
  idOf: IdOf,
  wishlistId: string,
  wish: SeedWish,
  addedById: string | null
) {
  const execute = yield* executor;

  const { id: wishId } = yield* first(
    yield* execute(
      db
        .insertInto("wishes")
        .values({
          addedById,
          archiveReason: wish.archived ?? null,
          archivedAt: wish.archived === undefined ? null : new Date(),
          note: wish.note ?? null,
          price: wish.price ?? null,
          title: wish.title,
          url: wish.url ?? null,
          wishlistId,
        })
        .returning("id")
    ),
    `Wish ${wish.title}`
  );

  if (wish.reservedBy !== undefined) {
    yield* seedReservation(
      wishId,
      wish,
      addedById,
      yield* idOf(wish.reservedBy)
    );
  }
});

/** A Wishlist with its Audience, Wishes and Secret Wishes, unless its Owner holds one of the name. */
const seedWishlist = Effect.fn(function* seedWishlist(
  ids: { readonly idOf: IdOf; readonly circleIdOf: CircleIdOf },
  wishlist: SeedWishlist
) {
  const execute = yield* executor;
  const ownerId = yield* ids.idOf(wishlist.owner);

  const existing = yield* execute(
    db
      .selectFrom("wishlists")
      .select("id")
      .where("ownerId", "=", ownerId)
      .where("name", "=", wishlist.name)
  );

  if (existing.length > 0) {
    return;
  }

  const { id: wishlistId } = yield* first(
    yield* execute(
      db
        .insertInto("wishlists")
        .values({
          audience: wishlist.audience.kind,
          eventDate:
            wishlist.eventInDays === undefined
              ? null
              : inDays(wishlist.eventInDays),
          name: wishlist.name,
          ownerId,
        })
        .returning("id")
    ),
    `Wishlist ${wishlist.name} of ${wishlist.owner}`
  );

  yield* seedAudience(ids, wishlistId, wishlist.owner, wishlist.audience);

  for (const wish of wishlist.wishes) {
    yield* seedWish(ids.idOf, wishlistId, wish, null);
  }

  for (const secret of wishlist.secretWishes ?? []) {
    const addedById = yield* ids.idOf(secret.addedBy);

    yield* seedWish(ids.idOf, wishlistId, secret, addedById);
  }
});

/**
 * `pnpm db:seed`, and a Deploy Preview's data (ADR 0006). Existing rows and
 * flags are kept, so it can run again.
 */
export const seed = Effect.gen(function* seed() {
  yield* seedDevUsers;
  yield* seedReleaseFlags;

  const idOf = yield* userIds;

  // The others keep their generated picture, so both looks of a User show.
  yield* seedProfilePictures([yield* idOf("friend"), yield* idOf("admin")]);

  yield* seedFriendships(idOf);
  yield* seedNotifications(idOf);

  const circleIdOf = yield* seedCircles(idOf);

  for (const wishlist of WISHLISTS) {
    yield* seedWishlist({ circleIdOf, idOf }, wishlist);
  }
}).pipe(Effect.orDie);
