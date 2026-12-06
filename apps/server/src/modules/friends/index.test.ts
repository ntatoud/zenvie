import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import {
  AcceptedInvite,
  Friend,
  Invite,
  InviteLink,
} from "@zenvie/contracts/friends/friend";

import {
  bodyOf,
  callAs,
  signUpUser,
  statusOf,
  tagOf,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser } from "#/modules/testing/index.ts";

const handler = testApp();

const get = async (path: string, user?: TestUser) =>
  await callAs(handler, user, "GET", path);

const post = async (path: string, user?: TestUser) =>
  await callAs(handler, user, "POST", path);

/** Signs a new User up, their Handle their name in lowercase. */
const signUp = async (displayName: string): Promise<TestUser> =>
  await signUpUser(handler, displayName.toLowerCase(), displayName);

const inviteTokenOf = async (user: TestUser) => {
  const { token } = await bodyOf(InviteLink, get("/friends/invite-link", user));

  return token;
};

const friendsOf = async (user: TestUser) => {
  const friends = await bodyOf(Schema.Array(Friend), get("/friends", user));

  return friends.map(({ displayName, id }) => ({ displayName, id }));
};

const accept = async (token: string, user?: TestUser) =>
  await post(`/invites/${token}/accept`, user);

let alice: TestUser;
let bob: TestUser;
let carol: TestUser;

const setUp = async () => {
  alice = await signUp("Alice");
  bob = await signUp("Bob");
  carol = await signUp("Carol");
};

describe("/api/friends and /api/invites", () => {
  beforeAll(setUp);

  it("gives a User one Invite link, 22 base64url characters, the same on every read", async () => {
    const token = await inviteTokenOf(alice);

    expect(token).toMatch(/^[\w-]{22}$/u);
    await expect(inviteTokenOf(alice)).resolves.toBe(token);
    await expect(inviteTokenOf(bob)).resolves.not.toBe(token);
  });

  it("reads an invite by its token without a Session: the inviter's display name and Handle", async () => {
    const token = await inviteTokenOf(alice);

    await expect(
      bodyOf(Invite, get(`/invites/${token}`))
    ).resolves.toStrictEqual({
      inviter: {
        displayName: "Alice",
        handle: "alice",
        id: alice.id,
        pictureHash: null,
      },
    });
  });

  it("answers 404 for a token no User holds", async () => {
    const response = await get("/invites/AAAAAAAAAAAAAAAAAAAAAA");

    expect(response.status).toBe(404);
    await expect(tagOf(response)).resolves.toBe("InviteNotFound");
  });

  it.each([
    ["a NUL byte", "%00"],
    ["a token too short", "abc"],
    ["a token with a character off base64url", "AAAAAAAAAAAAAAAAAAAAA."],
  ])("answers 404, not 500, for %s", async (_case, token) => {
    await expect(statusOf(get(`/invites/${token}`))).resolves.toBe(404);
    await expect(statusOf(accept(token, alice))).resolves.toBe(404);
  });
});

describe("/api/friends and /api/invites, accepting", () => {
  it("makes both Users Friends when one accepts the other's link", async () => {
    const token = await inviteTokenOf(alice);

    await expect(
      bodyOf(AcceptedInvite, accept(token, bob))
    ).resolves.toStrictEqual({ inviterHandle: "alice" });
    await expect(friendsOf(alice)).resolves.toContainEqual({
      displayName: "Bob",
      id: bob.id,
    });
    await expect(friendsOf(bob)).resolves.toContainEqual({
      displayName: "Alice",
      id: alice.id,
    });
  });

  it("answers one Friend by Handle, in any letter case, and 404 for anyone else", async () => {
    await expect(
      bodyOf(Friend, get("/friends/BOB", alice))
    ).resolves.toMatchObject({ handle: "bob", id: bob.id });

    const others = await Promise.all([
      statusOf(get(`/friends/${bob.handle}`, carol)),
      statusOf(get(`/friends/${alice.handle}`, alice)),
      statusOf(get("/friends/nobody", alice)),
      statusOf(get("/friends/%00", alice)),
    ]);

    expect(others).toStrictEqual([404, 404, 404, 404]);
  });
});

describe("/api/friends and /api/invites, accepting twice or one's own", () => {
  it("accepts again without an error when already Friends", async () => {
    const token = await inviteTokenOf(carol);
    await accept(token, alice);

    await expect(statusOf(accept(token, alice))).resolves.toBe(200);
    const carolsFriends = await friendsOf(carol);
    expect(carolsFriends.filter(({ id }) => id === alice.id)).toHaveLength(1);
  });

  it("creates nothing when a User accepts their own link", async () => {
    const dave = await signUp("Dave");
    const token = await inviteTokenOf(dave);

    await expect(
      bodyOf(AcceptedInvite, accept(token, dave))
    ).resolves.toStrictEqual({ inviterHandle: "dave" });
    await expect(friendsOf(dave)).resolves.toStrictEqual([]);
  });
});

describe("regenerating the Invite link", () => {
  let erin: TestUser;
  let old = "";
  let token = "";

  beforeAll(async () => {
    erin = await signUp("Erin");
    old = await inviteTokenOf(erin);
    await accept(old, bob);

    ({ token } = await bodyOf(InviteLink, post("/friends/invite-link", erin)));
  });

  it("gives a new token, which the User reads from then on", async () => {
    expect(token).not.toBe(old);
    expect(token).toMatch(/^[\w-]{22}$/u);
    await expect(inviteTokenOf(erin)).resolves.toBe(token);
  });

  it("kills the old token at once, for reading and accepting", async () => {
    const deadRead = await get(`/invites/${old}`);

    expect(deadRead.status).toBe(404);
    await expect(tagOf(deadRead)).resolves.toBe("InviteNotFound");
    await expect(statusOf(accept(old, carol))).resolves.toBe(404);
  });

  it("keeps the Friendships made through the old token", async () => {
    await expect(friendsOf(erin)).resolves.toStrictEqual([
      { displayName: "Bob", id: bob.id },
    ]);
  });
});

describe("/api/friends and /api/invites, listing and Sessions", () => {
  it("lists a User with no Friends as none", async () => {
    const frank = await signUp("Frank");

    await expect(friendsOf(frank)).resolves.toStrictEqual([]);
  });

  it.each([
    ["list Friends", "GET", "/friends"],
    ["read a Friend", "GET", "/friends/alice"],
    ["read the Invite link", "GET", "/friends/invite-link"],
    ["regenerate the Invite link", "POST", "/friends/invite-link"],
    ["accept an invite", "POST", "/invites/AAAAAAAAAAAAAAAAAAAAAA/accept"],
  ])("refuses to %s without a Session", async (_action, method, path) => {
    await expect(
      statusOf(callAs(handler, undefined, method, path))
    ).resolves.toBe(401);
  });
});
