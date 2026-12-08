import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  Notification,
  UnreadCount,
} from "@zenvie/contracts/notifications/notification";

import {
  TEST_PASSWORD,
  befriendUsers,
  bodyOf,
  callAs,
  recordedEmails,
  signUpNext,
  statusOf,
  testApp,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

const emails = recordedEmails();

const handler = testApp(undefined, { emails: emails.layer });

const signUp = async (name: string) => await signUpNext(handler, name, name);

const pair = async () => ({
  ana: await signUp("ana"),
  bo: await signUp("bo"),
});

const expectOk = async (response: Promise<Response>) => {
  await expect(statusOf(response)).resolves.toBeLessThan(300);
};

const send = async (from: TestUser, to: TestUser) => {
  await expectOk(
    callAs(handler, from, "POST", `/friend-requests/${to.handle}`)
  );
};

const answer = async (
  by: TestUser,
  from: TestUser,
  verb: "accept" | "decline"
) => {
  await expectOk(
    callAs(handler, by, "POST", `/friend-requests/${from.handle}/${verb}`)
  );
};

const cancel = async (by: TestUser, to: TestUser) => {
  await expectOk(
    callAs(handler, by, "DELETE", `/friend-requests/${to.handle}`)
  );
};

const notificationsOf = async (user: TestUser) =>
  await bodyOf(
    Schema.Array(Notification),
    callAs(handler, user, "GET", "/notifications")
  );

const otherOf = (notification: typeof Notification.Type) => {
  if (notification.kind === "friend-request") {
    return notification.requester.handle;
  }

  return "friend" in notification ? notification.friend.handle : null;
};

const summariesOf = async (user: TestUser) => {
  const notifications = await notificationsOf(user);

  return notifications.map((notification) => ({
    handle: otherOf(notification),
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

const readAll = async (user: TestUser) => {
  await expectOk(callAs(handler, user, "POST", "/notifications/read-all"));
};

describe("/api/notifications, a Friend request", () => {
  it("leaves its recipient an unread one from the requester, and none to the requester", async () => {
    const { ana, bo } = await pair();

    await send(ana, bo);

    await expect(summariesOf(bo)).resolves.toStrictEqual([
      { handle: ana.handle, kind: "friend-request", read: false },
    ]);
    await expect(unreadCountOf(bo)).resolves.toBe(1);
    await expect(notificationsOf(ana)).resolves.toStrictEqual([]);
  });

  it("carries the requester's name and Profile picture", async () => {
    const { ana, bo } = await pair();

    await send(ana, bo);

    const [notification] = await notificationsOf(bo);

    expect(notification).toMatchObject({
      kind: "friend-request",
      requester: { displayName: "ana", handle: ana.handle, id: ana.id },
    });
  });

  it("sends no email", async () => {
    const { ana, bo } = await pair();
    const before = emails.sent.length;

    await send(ana, bo);
    await answer(bo, ana, "accept");

    expect(emails.sent).toHaveLength(before);
  });

  it("leaves no second one when the request is sent again", async () => {
    const { ana, bo } = await pair();

    await send(ana, bo);
    await send(ana, bo);

    await expect(notificationsOf(bo)).resolves.toHaveLength(1);
  });

  it("leaves the recipient no trace once cancelled, in the list or the count", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);

    await cancel(ana, bo);

    await expect(unreadCountOf(bo)).resolves.toBe(0);
    await expect(notificationsOf(bo)).resolves.toStrictEqual([]);
  });

  it("hides once declined", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);

    await answer(bo, ana, "decline");

    await expect(notificationsOf(bo)).resolves.toStrictEqual([]);
  });

  it("hides once an Invite link makes them Friends", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);

    await befriendUsers(handler, ana, bo);

    await expect(summariesOf(bo)).resolves.toStrictEqual([]);
  });

  it("hides once the requester deletes themselves", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);

    await expectOk(
      callAs(handler, ana, "POST", "/me/delete", { password: TEST_PASSWORD })
    );

    await expect(unreadCountOf(bo)).resolves.toBe(0);
    await expect(notificationsOf(bo)).resolves.toStrictEqual([]);
  });

  it("revives a read one when the request is sent again: one row per requester", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);
    await notificationsOf(bo);
    await readAll(bo);
    await cancel(ana, bo);

    await send(ana, bo);

    await expect(summariesOf(bo)).resolves.toStrictEqual([
      { handle: ana.handle, kind: "friend-request", read: false },
    ]);
  });
});

describe("/api/notifications, a Friend request accepted", () => {
  it("leaves the requester an unread one from the User who accepted, who gets none", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);

    await answer(bo, ana, "accept");

    await expect(summariesOf(ana)).resolves.toStrictEqual([
      { handle: bo.handle, kind: "friend-request-accepted", read: false },
    ]);
    await expect(notificationsOf(bo)).resolves.toStrictEqual([]);
    await expect(unreadCountOf(bo)).resolves.toBe(0);
  });

  it("leaves one when the requests cross: the first requester's was accepted", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);

    await send(bo, ana);

    await expect(summariesOf(ana)).resolves.toStrictEqual([
      { handle: bo.handle, kind: "friend-request-accepted", read: false },
    ]);
    await expect(notificationsOf(bo)).resolves.toStrictEqual([]);
  });

  it("hides once they are no longer Friends", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);
    await answer(bo, ana, "accept");

    await expectOk(callAs(handler, bo, "DELETE", `/friends/${ana.handle}`));

    await expect(notificationsOf(ana)).resolves.toStrictEqual([]);
  });

  it("revives a read one when a new request is accepted: one row per Friend", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);
    await answer(bo, ana, "accept");
    await readAll(ana);
    await expectOk(callAs(handler, bo, "DELETE", `/friends/${ana.handle}`));

    await send(ana, bo);
    await answer(bo, ana, "accept");

    await expect(summariesOf(ana)).resolves.toStrictEqual([
      { handle: bo.handle, kind: "friend-request-accepted", read: false },
    ]);
  });
});
