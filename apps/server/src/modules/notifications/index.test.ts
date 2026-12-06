import { Effect, Layer, ManagedRuntime, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { SqlClient } from "effect/sql";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  Notification,
  UnreadCount,
} from "@zenvie/contracts/notifications/notification";

import { AppLayer } from "#/app.ts";
import {
  apiRequest as request,
  befriendUsers,
  lazyWebHandler,
  signUpUser,
  TestDatabase,
  TestEnv,
  TestEmails,
} from "#/modules/testing/index.ts";
import type { TestUser } from "#/modules/testing/index.ts";

const decodeList = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(Notification))
);

const decodeCount = Schema.decodeUnknownSync(UnreadCount);

// One memo map: the handler and `database` share one PGlite database, so a
// test can age a Notification past its ninety days.
const memoMap = Layer.makeMemoMapUnsafe();

const { handler, dispose } = lazyWebHandler(() =>
  HttpRouter.toWebHandler(
    AppLayer.pipe(Layer.provide([TestDatabase, TestEnv, TestEmails])),
    { disableLogger: true, memoMap }
  )
);

const database = ManagedRuntime.make(TestDatabase, { memoMap });

const disposeAll = async () => {
  await dispose();
  await database.dispose();
};

let users = 0;

/** A new User, their Handle unique to the file. */
const signUp = async (name: string): Promise<TestUser> => {
  users += 1;

  return await signUpUser(handler, `${name}_${users}`, name);
};

/** `user`'s Notifications, newest first. */
const notificationsOf = async (user: TestUser) => {
  const response = await handler(request("GET", "/notifications", user.cookie));
  expect(response.status).toBe(200);

  return decodeList(await response.json());
};

/** The Handle of the Friend a new Friend Notification is about. */
const friendHandle = (notification: typeof Notification.Type) =>
  notification.kind === "new-friend" ? notification.friend.handle : null;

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
  const response = await handler(
    request("GET", "/notifications/unread-count", user.cookie)
  );

  expect(response.status).toBe(200);

  return decodeCount(await response.json()).count;
};

const unfriend = async (user: TestUser, friend: TestUser) => {
  const response = await handler(
    request("DELETE", `/friends/${friend.handle}`, user.cookie)
  );

  expect(response.status).toBe(204);
};

const markRead = async (user: TestUser, id: string) =>
  await handler(request("POST", `/notifications/${id}/read`, user.cookie));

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

    const response = await handler(
      request("POST", "/notifications/read-all", alice.cookie)
    );

    expect(response.status).toBe(204);
    await expect(unreadCountOf(alice)).resolves.toBe(0);
  });

  it("deletes one, and answers 404 for it after", async () => {
    const { alice } = await newFriends();
    const [notification] = await notificationsOf(alice);
    const path = `/notifications/${notification?.id}`;

    const deleted = await handler(request("DELETE", path, alice.cookie));
    const again = await handler(request("DELETE", path, alice.cookie));

    expect(deleted.status).toBe(204);
    expect(again.status).toBe(404);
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

    const response = await handler(
      request("DELETE", "/notifications/read", alice.cookie)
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
    const response = await handler(request("GET", "/notifications"));

    expect(response.status).toBe(401);
  });
});

describe("/api/notifications, hiding", () => {
  afterAll(disposeAll);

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
