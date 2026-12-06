import { Effect, Layer, ManagedRuntime, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  Notification,
  UnreadCount,
} from "@zenvie/contracts/notifications/notification";

import {
  addWish,
  befriendUsers,
  bodyOf,
  callAs,
  createCircle,
  createWishlist,
  signUpNext,
  statusOf,
  testApp,
  TestDatabase,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

// One memo map: the handler and `database` share one PGlite database, so a
// test can age a Notification past its ninety days.
const memoMap = Layer.makeMemoMapUnsafe();

const handler = testApp(TestDatabase, { memoMap });

const database = ManagedRuntime.make(TestDatabase, { memoMap });

/** A call that must succeed. */
const call = async (
  user: TestUser,
  method: "DELETE" | "GET" | "POST" | "PUT",
  path: string,
  body?: ApiBody
) => {
  const response = await callAs(handler, user, method, path, body);
  expect(response.status).toBeLessThan(300);

  return response;
};

const signUp = async (name: string) => await signUpNext(handler, name, name);

/** `user`'s Notifications, newest first. */
const notificationsOf = async (user: TestUser) =>
  await bodyOf(
    Schema.Array(Notification),
    callAs(handler, user, "GET", "/notifications")
  );

/** The Handle of the User a new Friend or a Secret Wish reserved is about. */
const friendHandle = (notification: typeof Notification.Type) => {
  if (notification.kind === "new-friend") {
    return notification.friend.handle;
  }

  return notification.kind === "secret-wish-reserved"
    ? notification.reserver.handle
    : null;
};

/** `user`'s Notifications, each as its kind, the Handle it is about and whether it is read. */
const summariesOf = async (user: TestUser) => {
  const notifications = await notificationsOf(user);

  return notifications.map((notification) => ({
    handle: friendHandle(notification),
    kind: notification.kind,
    read: notification.read,
  }));
};

const unreadCountOf = async (user: TestUser) => {
  const { count } = await bodyOf(
    UnreadCount,
    callAs(handler, user, "GET", "/notifications/unread-count")
  );

  return count;
};

const unfriend = async (user: TestUser, friend: TestUser) => {
  await expect(
    statusOf(callAs(handler, user, "DELETE", `/friends/${friend.handle}`))
  ).resolves.toBe(204);
};

const markRead = async (user: TestUser, id: string) =>
  await callAs(handler, user, "POST", `/notifications/${id}/read`);

/** Two new Users, `bob` having accepted `alice`'s Invite link. */
const newFriends = async () => {
  const alice = await signUp("alice");
  const bob = await signUp("bob");
  await befriendUsers(handler, alice, bob);

  return { alice, bob };
};

/** Moves every Notification of `user` back `days` days. */
const age = async (user: TestUser, days: number) => {
  await database.runPromise(
    Effect.gen(function* ageNotifications() {
      const sql = yield* SqlClient.SqlClient;

      yield* sql`
        UPDATE notifications
        SET updated_at = now() - make_interval(days => ${days})
        WHERE user_id = ${user.id}
      `;
    }).pipe(Effect.orDie)
  );
};

describe("/api/notifications, a new Friend", () => {
  it("leaves the inviter an unread Notification, and none to the User who accepted", async () => {
    const { alice, bob } = await newFriends();

    await expect(summariesOf(alice)).resolves.toStrictEqual([
      { handle: bob.handle, kind: "new-friend", read: false },
    ]);
    await expect(notificationsOf(bob)).resolves.toStrictEqual([]);
    await expect(unreadCountOf(alice)).resolves.toBe(1);
  });

  it("leaves none when the Users were Friends already", async () => {
    const { alice, bob } = await newFriends();

    await befriendUsers(handler, alice, bob);

    await expect(notificationsOf(alice)).resolves.toHaveLength(1);
  });

  it("leaves none when a User accepts their own link", async () => {
    const carol = await signUp("carol");

    await befriendUsers(handler, carol, carol);

    await expect(notificationsOf(carol)).resolves.toStrictEqual([]);
  });

  it("updates an unread one about the same Friend in place", async () => {
    const { alice, bob } = await newFriends();
    await unfriend(alice, bob);

    await befriendUsers(handler, alice, bob);

    await expect(notificationsOf(alice)).resolves.toHaveLength(1);
  });

  it("never changes a read one: a new one joins it", async () => {
    const { alice, bob } = await newFriends();
    const [first] = await notificationsOf(alice);
    const read = await markRead(alice, first?.id ?? "");
    expect(read.status).toBe(204);
    await unfriend(alice, bob);

    await befriendUsers(handler, alice, bob);

    const after = await notificationsOf(alice);
    expect(
      after.map((notification) => [
        friendHandle(notification),
        notification.read,
      ])
    ).toStrictEqual([
      [bob.handle, false],
      [bob.handle, true],
    ]);
    expect(after[1]?.id).toBe(first?.id);
  });
});

const IdOnly = Schema.Struct({ id: Schema.String });

/** A Secret Wish `adder` adds, unreserved unless `reserve`, to `owner`'s Wishlist. */
const secretWishOf = async (
  adder: TestUser,
  owner: TestUser,
  wishlistId: string,
  reserve = false
) => {
  const { id } = await bodyOf(
    IdOnly,
    call(
      adder,
      "POST",
      `/friends/${owner.handle}/wishlists/${wishlistId}/secret-wishes`,
      {
        imageUrl: null,
        note: null,
        price: null,
        reserve,
        title: "Concert tickets",
        url: null,
      }
    ),
    201
  );

  return id;
};

const reserve = async (user: TestUser, wishId: string) =>
  await call(user, "POST", `/wishes/${wishId}/reservation`, { comment: null });

/** `user`'s Secret Wish reserved Notifications. */
const reservedOf = async (user: TestUser) => {
  const notifications = await notificationsOf(user);

  return notifications.filter(
    (notification) => notification.kind === "secret-wish-reserved"
  );
};

/**
 * `owner`'s Wishlist, Friends with `adder` and `reserver`, and a Secret Wish
 * `adder` added to it, left for another Friend to reserve. `adder` has read
 * and deleted the Notifications the setup left them.
 */
const secretWish = async () => {
  const owner = await signUp("alice");
  const adder = await signUp("bob");
  const reserver = await signUp("carol");
  await befriendUsers(handler, owner, adder);
  await befriendUsers(handler, owner, reserver);

  const { id: wishlistId } = await createWishlist(handler, owner, {
    audience: { kind: "all-friends" },
  });

  const wishId = await secretWishOf(adder, owner, wishlistId);
  await call(adder, "POST", "/notifications/read-all");
  await call(adder, "DELETE", "/notifications/read");

  return { adder, owner, reserver, wishId, wishlistId };
};

describe("/api/notifications, a Secret Wish reserved", () => {
  it("leaves the Friend who added it an unread Notification, worded from the Wish, its Owner and its reserver", async () => {
    const { adder, owner, reserver, wishId, wishlistId } = await secretWish();

    await reserve(reserver, wishId);

    await expect(reservedOf(adder)).resolves.toMatchObject([
      {
        kind: "secret-wish-reserved",
        owner: { handle: owner.handle },
        read: false,
        reserver: {
          displayName: "carol",
          handle: reserver.handle,
          id: reserver.id,
        },
        wish: { title: "Concert tickets" },
        wishlistId,
      },
    ]);
    await expect(unreadCountOf(adder)).resolves.toBe(1);
  });

  it("never reaches the Owner, nor the reserver", async () => {
    const { owner, reserver, wishId } = await secretWish();

    await reserve(reserver, wishId);

    await expect(reservedOf(owner)).resolves.toStrictEqual([]);
    await expect(reservedOf(reserver)).resolves.toStrictEqual([]);
  });

  it("leaves none when its creator reserves it, at once or later", async () => {
    const { adder, owner, wishId, wishlistId } = await secretWish();
    await secretWishOf(adder, owner, wishlistId, true);

    await reserve(adder, wishId);

    await expect(reservedOf(adder)).resolves.toStrictEqual([]);
  });

  it("leaves none for a Wish of the Owner's own", async () => {
    const { adder, owner, reserver, wishlistId } = await secretWish();

    const scarf = await addWish(handler, owner, wishlistId, {
      title: "Scarf",
    });

    await reserve(reserver, scarf.id);

    await expect(reservedOf(adder)).resolves.toStrictEqual([]);
  });

  it("leaves none when the Reservation is cancelled, and hides the one it left", async () => {
    const { adder, reserver, wishId } = await secretWish();
    await reserve(reserver, wishId);

    await call(reserver, "DELETE", `/wishes/${wishId}/reservation`);

    await expect(unreadCountOf(adder)).resolves.toBe(0);
    await expect(reservedOf(adder)).resolves.toStrictEqual([]);
  });

  it("replaces a read one when the Wish is reserved again: one row per Wish", async () => {
    const { adder, owner, reserver, wishId } = await secretWish();
    const other = await signUp("dave");
    await befriendUsers(handler, owner, other);
    await reserve(reserver, wishId);
    const [first] = await reservedOf(adder);
    await markRead(adder, first?.id ?? "");
    await call(reserver, "DELETE", `/wishes/${wishId}/reservation`);

    await reserve(other, wishId);

    await expect(reservedOf(adder)).resolves.toMatchObject([
      { id: first?.id, read: false, reserver: { handle: other.handle } },
    ]);
  });

  it("reaches a creator who sees the Wishlist through a Circle", async () => {
    const { adder, owner, reserver, wishId, wishlistId } = await secretWish();
    const { id: circleId } = await createCircle(handler, owner, "Family");
    await call(owner, "PUT", `/circles/${circleId}/friends/${adder.handle}`);
    await call(owner, "PUT", `/circles/${circleId}/friends/${reserver.handle}`);
    await call(owner, "PUT", `/wishlists/${wishlistId}/audience`, {
      audience: { circleIds: [circleId], friendIds: [], kind: "some" },
    });

    await reserve(reserver, wishId);

    await expect(reservedOf(adder)).resolves.toMatchObject([
      { reserver: { handle: reserver.handle } },
    ]);
  });

  it("hides once its creator no longer sees the Wishlist", async () => {
    const { adder, owner, reserver, wishId, wishlistId } = await secretWish();
    await reserve(reserver, wishId);

    await call(owner, "PUT", `/wishlists/${wishlistId}/audience`, {
      audience: { kind: "only-me" },
    });

    await expect(unreadCountOf(adder)).resolves.toBe(0);
    await expect(reservedOf(adder)).resolves.toStrictEqual([]);
  });

  it("hides once the Wishlist is deleted", async () => {
    const { adder, owner, reserver, wishId, wishlistId } = await secretWish();
    await reserve(reserver, wishId);

    await call(owner, "DELETE", `/wishlists/${wishlistId}`);

    await expect(unreadCountOf(adder)).resolves.toBe(0);
    await expect(reservedOf(adder)).resolves.toStrictEqual([]);
  });

  it("hides once its creator and the Owner are no longer Friends", async () => {
    const { adder, owner, reserver, wishId } = await secretWish();
    await reserve(reserver, wishId);

    await unfriend(owner, adder);

    await expect(unreadCountOf(adder)).resolves.toBe(0);
    await expect(reservedOf(adder)).resolves.toStrictEqual([]);
  });
});

describe("/api/notifications, reading and deleting", () => {
  it("marks one read, which leaves the unread count", async () => {
    const { alice } = await newFriends();
    const [notification] = await notificationsOf(alice);

    const response = await markRead(alice, notification?.id ?? "");

    expect(response.status).toBe(204);
    await expect(notificationsOf(alice)).resolves.toMatchObject([
      { read: true },
    ]);
    await expect(unreadCountOf(alice)).resolves.toBe(0);
  });

  it("answers 404 for another User's Notification, and leaves it unread", async () => {
    const { alice, bob } = await newFriends();
    const [notification] = await notificationsOf(alice);

    const response = await markRead(bob, notification?.id ?? "");

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "NotificationNotFound",
    });
    await expect(unreadCountOf(alice)).resolves.toBe(1);
  });

  it("marks all read", async () => {
    const alice = await signUp("alice");
    await befriendUsers(handler, alice, await signUp("bob"));
    await befriendUsers(handler, alice, await signUp("carol"));

    const response = await callAs(
      handler,
      alice,
      "POST",
      "/notifications/read-all"
    );

    expect(response.status).toBe(204);
    await expect(unreadCountOf(alice)).resolves.toBe(0);
  });

  it("deletes one, and answers 404 for it after", async () => {
    const { alice } = await newFriends();
    const [notification] = await notificationsOf(alice);
    const path = `/notifications/${notification?.id}`;

    await expect(
      statusOf(callAs(handler, alice, "DELETE", path))
    ).resolves.toBe(204);
    await expect(
      statusOf(callAs(handler, alice, "DELETE", path))
    ).resolves.toBe(404);
    await expect(notificationsOf(alice)).resolves.toStrictEqual([]);
  });

  it("deletes every read one and keeps the unread", async () => {
    const alice = await signUp("alice");
    const bob = await signUp("bob");
    const carol = await signUp("carol");
    await befriendUsers(handler, alice, bob);
    const [read] = await notificationsOf(alice);
    await markRead(alice, read?.id ?? "");
    await befriendUsers(handler, alice, carol);

    const response = await callAs(
      handler,
      alice,
      "DELETE",
      "/notifications/read"
    );

    expect(response.status).toBe(204);
    await expect(summariesOf(alice)).resolves.toStrictEqual([
      { handle: carol.handle, kind: "new-friend", read: false },
    ]);
  });

  it("answers 400 for an id that is no uuid", async () => {
    const alice = await signUp("alice");

    const response = await markRead(alice, "not-a-uuid");

    expect(response.status).toBe(400);
  });

  it("answers 401 without a Session", async () => {
    await expect(
      statusOf(callAs(handler, undefined, "GET", "/notifications"))
    ).resolves.toBe(401);
  });
});

describe("/api/notifications, hiding", () => {
  afterAll(async () => {
    await database.dispose();
  });

  it("hides one about a Friend no longer a Friend, from the list and the count", async () => {
    const { alice, bob } = await newFriends();

    await unfriend(bob, alice);

    await expect(unreadCountOf(alice)).resolves.toBe(0);
    await expect(notificationsOf(alice)).resolves.toStrictEqual([]);
  });

  it("deletes a hidden one on list, so a new Friendship leaves a fresh one", async () => {
    const { alice, bob } = await newFriends();
    const [old] = await notificationsOf(alice);
    await markRead(alice, old?.id ?? "");
    await unfriend(bob, alice);
    await notificationsOf(alice);

    await befriendUsers(handler, alice, bob);

    await expect(notificationsOf(alice)).resolves.toMatchObject([
      { read: false },
    ]);
  });

  it("deletes one over ninety days old, and keeps one of eighty-nine", async () => {
    const { alice: old } = await newFriends();
    const { alice: recent } = await newFriends();

    await age(old, 91);
    await age(recent, 89);

    await expect(unreadCountOf(old)).resolves.toBe(0);
    await expect(notificationsOf(old)).resolves.toStrictEqual([]);
    await expect(unreadCountOf(recent)).resolves.toBe(1);
    await expect(notificationsOf(recent)).resolves.toHaveLength(1);
  });
});
