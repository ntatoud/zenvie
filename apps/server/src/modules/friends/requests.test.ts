import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { Friend } from "@zenvie/contracts/friends/friend";
import {
  FriendRequests,
  SentFriendRequest,
} from "@zenvie/contracts/friends/friend-request";
import { UserSearch } from "@zenvie/contracts/friends/user-search";

import {
  TEST_PASSWORD,
  befriendUsers,
  bodyOf,
  callAs,
  recordedEmails,
  refusalOf,
  signUpNext,
  statusOf,
  testApp,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

const emails = recordedEmails();

const handler = testApp(undefined, { emails: emails.layer });

const send = async (from: TestUser, to: Pick<TestUser, "handle">) =>
  await bodyOf(
    SentFriendRequest,
    callAs(handler, from, "POST", `/friend-requests/${to.handle}`)
  );

const answer = async (
  by: TestUser,
  from: Pick<TestUser, "handle">,
  verb: "accept" | "decline"
) =>
  await callAs(handler, by, "POST", `/friend-requests/${from.handle}/${verb}`);

const cancel = async (by: TestUser, to: Pick<TestUser, "handle">) =>
  await callAs(handler, by, "DELETE", `/friend-requests/${to.handle}`);

const requestsOf = async (user: TestUser) => {
  const { received, sent } = await bodyOf(
    FriendRequests,
    callAs(handler, user, "GET", "/friend-requests")
  );

  return {
    received: received.map(({ handle }) => handle),
    sent: sent.map(({ handle }) => handle),
  };
};

const friendHandlesOf = async (user: TestUser) => {
  const friends = await bodyOf(
    Schema.Array(Friend),
    callAs(handler, user, "GET", "/friends")
  );

  return friends.map(({ handle }) => handle);
};

const NONE = { received: [], sent: [] };

const pair = async () => ({
  ana: await signUpNext(handler, "req_ana", "Ana"),
  bo: await signUpNext(handler, "req_bo", "Bo"),
});

describe("/api/friend-requests", () => {
  it("shows a sent request to both sides, with only the other's name, Handle and Profile picture", async () => {
    const { ana, bo } = await pair();

    await expect(send(ana, bo)).resolves.toStrictEqual({ status: "pending" });

    const toBo = await bodyOf(
      FriendRequests,
      callAs(handler, bo, "GET", "/friend-requests")
    );

    expect(
      toBo.received.map(({ displayName, handle, id, pictureUrl }) => ({
        displayName,
        handle,
        id,
        pictureUrl,
      }))
    ).toStrictEqual([
      { displayName: "Ana", handle: ana.handle, id: ana.id, pictureUrl: null },
    ]);
    expect(toBo.sent).toStrictEqual([]);
    await expect(requestsOf(ana)).resolves.toStrictEqual({
      received: [],
      sent: [bo.handle],
    });
  });

  it("finds the recipient by Handle in any letter case", async () => {
    const { ana, bo } = await pair();

    await send(ana, { handle: bo.handle.toUpperCase() });

    await expect(requestsOf(bo)).resolves.toStrictEqual({
      received: [ana.handle],
      sent: [],
    });
  });

  it("lists received requests newest first", async () => {
    const { ana, bo } = await pair();
    const cy = await signUpNext(handler, "req_cy");

    await send(ana, cy);
    await send(bo, cy);

    await expect(requestsOf(cy)).resolves.toStrictEqual({
      received: [bo.handle, ana.handle],
      sent: [],
    });
  });

  it("refuses a Handle no other User has", async () => {
    const { ana } = await pair();

    await expect(
      refusalOf(callAs(handler, ana, "POST", "/friend-requests/nobody_here"))
    ).resolves.toStrictEqual({ status: 404, tag: "UserNotFound" });
    await expect(
      refusalOf(callAs(handler, ana, "POST", `/friend-requests/${ana.handle}`))
    ).resolves.toStrictEqual({ status: 404, tag: "UserNotFound" });
    await expect(requestsOf(ana)).resolves.toStrictEqual(NONE);
  });

  it("keeps one request when the same User asks again", async () => {
    const { ana, bo } = await pair();

    await send(ana, bo);

    await expect(send(ana, bo)).resolves.toStrictEqual({ status: "pending" });
    await expect(requestsOf(bo)).resolves.toStrictEqual({
      received: [ana.handle],
      sent: [],
    });
  });

  it("makes both Friends at once when each asks the other, and ends the request", async () => {
    const { ana, bo } = await pair();

    await send(ana, bo);

    await expect(send(bo, ana)).resolves.toStrictEqual({ status: "friends" });
    await expect(requestsOf(ana)).resolves.toStrictEqual(NONE);
    await expect(requestsOf(bo)).resolves.toStrictEqual(NONE);
    await expect(friendHandlesOf(ana)).resolves.toStrictEqual([bo.handle]);
  });

  it("asks nothing of a Friend", async () => {
    const { ana, bo } = await pair();
    await befriendUsers(handler, ana, bo);

    await expect(send(ana, bo)).resolves.toStrictEqual({ status: "friends" });
    await expect(requestsOf(bo)).resolves.toStrictEqual(NONE);
  });

  it("accepts a request: both become Friends and it ends", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);

    const accepted = await bodyOf(Friend, answer(bo, ana, "accept"));

    expect(accepted.handle).toBe(ana.handle);
    await expect(requestsOf(ana)).resolves.toStrictEqual(NONE);
    await expect(requestsOf(bo)).resolves.toStrictEqual(NONE);
    await expect(friendHandlesOf(ana)).resolves.toStrictEqual([bo.handle]);
    await expect(friendHandlesOf(bo)).resolves.toStrictEqual([ana.handle]);
  });

  it("lets only the recipient answer a request", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);

    await expect(refusalOf(answer(ana, bo, "accept"))).resolves.toStrictEqual({
      status: 404,
      tag: "FriendRequestNotFound",
    });
    await expect(refusalOf(answer(ana, bo, "decline"))).resolves.toStrictEqual({
      status: 404,
      tag: "FriendRequestNotFound",
    });
    await expect(friendHandlesOf(ana)).resolves.toStrictEqual([]);
  });

  describe("a declined request", () => {
    it("leaves the recipient's list, and stays pending for the requester", async () => {
      const { ana, bo } = await pair();
      await send(ana, bo);

      await expect(statusOf(answer(bo, ana, "decline"))).resolves.toBe(204);

      await expect(requestsOf(bo)).resolves.toStrictEqual(NONE);
      await expect(requestsOf(ana)).resolves.toStrictEqual({
        received: [],
        sent: [bo.handle],
      });
    });

    it("cannot be asked again, nor accepted or declined again", async () => {
      const { ana, bo } = await pair();
      await send(ana, bo);
      await answer(bo, ana, "decline");

      await expect(send(ana, bo)).resolves.toStrictEqual({
        status: "pending",
      });
      await expect(requestsOf(bo)).resolves.toStrictEqual(NONE);
      await expect(refusalOf(answer(bo, ana, "accept"))).resolves.toStrictEqual(
        { status: 404, tag: "FriendRequestNotFound" }
      );
      await expect(
        refusalOf(answer(bo, ana, "decline"))
      ).resolves.toStrictEqual({ status: 404, tag: "FriendRequestNotFound" });
    });

    it("still makes both Friends when the recipient asks the requester", async () => {
      const { ana, bo } = await pair();
      await send(ana, bo);
      await answer(bo, ana, "decline");

      await expect(send(bo, ana)).resolves.toStrictEqual({ status: "friends" });
      await expect(requestsOf(ana)).resolves.toStrictEqual(NONE);
      await expect(friendHandlesOf(bo)).resolves.toStrictEqual([ana.handle]);
    });
  });

  describe("a cancelled request", () => {
    it("ends for both sides, declined or not, and either may ask again", async () => {
      const { ana, bo } = await pair();
      await send(ana, bo);
      await answer(bo, ana, "decline");

      await expect(statusOf(cancel(ana, bo))).resolves.toBe(204);

      await expect(requestsOf(ana)).resolves.toStrictEqual(NONE);
      await expect(send(bo, ana)).resolves.toStrictEqual({ status: "pending" });
    });

    it("is only the requester's to cancel", async () => {
      const { ana, bo } = await pair();
      await send(ana, bo);

      await expect(refusalOf(cancel(bo, ana))).resolves.toStrictEqual({
        status: 404,
        tag: "FriendRequestNotFound",
      });
      await expect(requestsOf(bo)).resolves.toStrictEqual({
        received: [ana.handle],
        sent: [],
      });
    });
  });

  it("shows neither side the other's Friend page or Wishlists while pending", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);

    await expect(
      statusOf(callAs(handler, ana, "GET", `/friends/${bo.handle}`))
    ).resolves.toBe(404);
    await expect(
      statusOf(callAs(handler, bo, "GET", `/friends/${ana.handle}/wishlists`))
    ).resolves.toBe(404);
    await expect(friendHandlesOf(ana)).resolves.toStrictEqual([]);
  });

  it("ends when one accepts the other's Invite link", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);
    await answer(bo, ana, "decline");

    await befriendUsers(handler, bo, ana);

    await expect(requestsOf(ana)).resolves.toStrictEqual(NONE);
    await expect(friendHandlesOf(ana)).resolves.toStrictEqual([bo.handle]);
  });

  it("ends with the deletion of either User", async () => {
    const { ana, bo } = await pair();
    const cy = await signUpNext(handler, "req_cy");
    await send(ana, bo);
    await send(cy, ana);

    await callAs(handler, ana, "POST", "/me/delete", {
      password: TEST_PASSWORD,
    });

    await expect(requestsOf(bo)).resolves.toStrictEqual(NONE);
    await expect(requestsOf(cy)).resolves.toStrictEqual(NONE);
  });

  it("outlives a Handle change", async () => {
    const { ana, bo } = await pair();
    await send(ana, bo);
    const handle = `${ana.handle}_new`;

    await callAs(handler, ana, "PUT", "/me/handle", { handle });

    await expect(requestsOf(bo)).resolves.toStrictEqual({
      received: [handle],
      sent: [],
    });
    await expect(
      bodyOf(Friend, answer(bo, { handle }, "accept"))
    ).resolves.toMatchObject({ handle });
  });

  it("can be sent again once a Friendship ends", async () => {
    const { ana, bo } = await pair();
    await befriendUsers(handler, ana, bo);
    await callAs(handler, bo, "DELETE", `/friends/${ana.handle}`);

    await expect(send(bo, ana)).resolves.toStrictEqual({ status: "pending" });
  });

  it("sends no email", async () => {
    const { ana, bo } = await pair();
    const before = emails.sent.length;

    await send(ana, bo);
    await answer(bo, ana, "accept");

    expect(emails.sent).toHaveLength(before);
  });

  it("needs a Session", async () => {
    await expect(
      statusOf(callAs(handler, undefined, "GET", "/friend-requests"))
    ).resolves.toBe(401);
    await expect(
      statusOf(callAs(handler, undefined, "POST", "/friend-requests/anyone"))
    ).resolves.toBe(401);
  });
});

const relationsFound = async (searcher: TestUser, prefix: string) => {
  const { users } = await bodyOf(
    UserSearch,
    callAs(handler, searcher, "GET", `/user-search?query=${prefix}`)
  );

  return Object.fromEntries(
    users.map(({ handle, relation }) => [handle, relation])
  );
};

describe("a User search result", () => {
  it("tells how each User stands with the searcher", async () => {
    const searcher = await signUpNext(handler, "rel_me");
    const friend = await signUpNext(handler, "relx_friend");
    const asked = await signUpNext(handler, "relx_asked");
    const asking = await signUpNext(handler, "relx_asking");
    const declined = await signUpNext(handler, "relx_declined");
    const stranger = await signUpNext(handler, "relx_stranger");
    await befriendUsers(handler, searcher, friend);
    await send(searcher, asked);
    await send(asking, searcher);
    await send(declined, searcher);
    await answer(searcher, declined, "decline");

    await expect(relationsFound(searcher, "relx")).resolves.toStrictEqual({
      [asked.handle]: "sent",
      [asking.handle]: "received",
      [declined.handle]: "none",
      [friend.handle]: "friend",
      [stranger.handle]: "none",
    });
    await expect(relationsFound(declined, "rel_me")).resolves.toStrictEqual({
      [searcher.handle]: "sent",
    });
  });
});
