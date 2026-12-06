import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import {
  AcceptedInvite,
  Friend,
  Invite,
  InviteLink,
} from "@zenvie/contracts/friends/friend";

import {
  apiRequest as request,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser } from "#/modules/testing/index.ts";

const decodeFriends = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(Friend))
);

const decodeFriend = Schema.decodeUnknownSync(Schema.toCodecJson(Friend));

const decodeInviteLink = Schema.decodeUnknownSync(InviteLink);
const decodeInvite = Schema.decodeUnknownSync(Invite);
const decodeAccepted = Schema.decodeUnknownSync(AcceptedInvite);

const get = (path: string, cookie?: string): Request =>
  request("GET", path, cookie);

const post = (path: string, cookie?: string): Request =>
  request("POST", path, cookie);

const handler = testApp();

/** Signs a new User up, their Handle their name in lowercase. */
const signUp = async (displayName: string): Promise<TestUser> =>
  await signUpUser(handler, displayName.toLowerCase(), displayName);

const inviteTokenOf = async (cookie: string): Promise<string> => {
  const response = await handler(get("/friends/invite-link", cookie));
  expect(response.status).toBe(200);

  return decodeInviteLink(await response.json()).token;
};

const friendsOf = async (cookie: string) => {
  const response = await handler(get("/friends", cookie));
  expect(response.status).toBe(200);

  return decodeFriends(await response.json()).map(({ displayName, id }) => ({
    displayName,
    id,
  }));
};

const accept = async (token: string, cookie?: string) =>
  await handler(post(`/invites/${token}/accept`, cookie));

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
    const token = await inviteTokenOf(alice.cookie);

    expect(token).toMatch(/^[\w-]{22}$/u);
    await expect(inviteTokenOf(alice.cookie)).resolves.toBe(token);
    await expect(inviteTokenOf(bob.cookie)).resolves.not.toBe(token);
  });

  it("reads an invite by its token without a Session: the inviter's display name and Handle", async () => {
    const token = await inviteTokenOf(alice.cookie);

    const response = await handler(get(`/invites/${token}`));

    expect(response.status).toBe(200);
    expect(decodeInvite(await response.json())).toStrictEqual({
      inviter: {
        displayName: "Alice",
        handle: "alice",
        id: alice.id,
        pictureHash: null,
      },
    });
  });

  it("answers 404 for a token no User holds", async () => {
    const response = await handler(get("/invites/AAAAAAAAAAAAAAAAAAAAAA"));

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "InviteNotFound",
    });
  });

  it.each([
    ["a NUL byte", "%00"],
    ["a token too short", "abc"],
    ["a token with a character off base64url", "AAAAAAAAAAAAAAAAAAAAA."],
  ])("answers 404, not 500, for %s", async (_case, token) => {
    const read = await handler(get(`/invites/${token}`));
    const accepted = await accept(token, alice.cookie);

    expect(read.status).toBe(404);
    expect(accepted.status).toBe(404);
  });
});

describe("/api/friends and /api/invites, accepting", () => {
  it("makes both Users Friends when one accepts the other's link", async () => {
    const token = await inviteTokenOf(alice.cookie);

    const response = await accept(token, bob.cookie);

    expect(response.status).toBe(200);
    expect(decodeAccepted(await response.json())).toStrictEqual({
      inviterHandle: "alice",
    });
    await expect(friendsOf(alice.cookie)).resolves.toContainEqual({
      displayName: "Bob",
      id: bob.id,
    });
    await expect(friendsOf(bob.cookie)).resolves.toContainEqual({
      displayName: "Alice",
      id: alice.id,
    });
  });

  it("answers one Friend by Handle, in any letter case, and 404 for anyone else", async () => {
    const friend = await handler(get("/friends/BOB", alice.cookie));
    const stranger = await handler(get(`/friends/${bob.handle}`, carol.cookie));
    const self = await handler(get(`/friends/${alice.handle}`, alice.cookie));
    const nobody = await handler(get("/friends/nobody", alice.cookie));
    const notAHandle = await handler(get("/friends/%00", alice.cookie));

    expect(friend.status).toBe(200);
    expect(decodeFriend(await friend.json())).toMatchObject({
      handle: "bob",
      id: bob.id,
    });
    expect(
      [stranger, self, nobody, notAHandle].map(({ status }) => status)
    ).toStrictEqual([404, 404, 404, 404]);
  });
});

describe("/api/friends and /api/invites, accepting twice or one's own", () => {
  it("accepts again without an error when already Friends", async () => {
    const token = await inviteTokenOf(carol.cookie);
    await accept(token, alice.cookie);

    const again = await accept(token, alice.cookie);

    expect(again.status).toBe(200);
    const carolsFriends = await friendsOf(carol.cookie);
    expect(carolsFriends.filter(({ id }) => id === alice.id)).toHaveLength(1);
  });

  it("creates nothing when a User accepts their own link", async () => {
    const dave = await signUp("Dave");
    const token = await inviteTokenOf(dave.cookie);

    const response = await accept(token, dave.cookie);

    expect(response.status).toBe(200);
    expect(decodeAccepted(await response.json())).toStrictEqual({
      inviterHandle: "dave",
    });
    await expect(friendsOf(dave.cookie)).resolves.toStrictEqual([]);
  });
});

describe("regenerating the Invite link", () => {
  let erin: TestUser;
  let old = "";
  let token = "";

  beforeAll(async () => {
    erin = await signUp("Erin");
    old = await inviteTokenOf(erin.cookie);
    await accept(old, bob.cookie);

    const regenerated = await handler(
      post("/friends/invite-link", erin.cookie)
    );

    ({ token } = decodeInviteLink(await regenerated.json()));
  });

  it("gives a new token, which the User reads from then on", async () => {
    expect(token).not.toBe(old);
    expect(token).toMatch(/^[\w-]{22}$/u);
    await expect(inviteTokenOf(erin.cookie)).resolves.toBe(token);
  });

  it("kills the old token at once, for reading and accepting", async () => {
    const deadRead = await handler(get(`/invites/${old}`));
    const deadAccept = await accept(old, carol.cookie);

    expect(deadRead.status).toBe(404);
    await expect(deadRead.json()).resolves.toStrictEqual({
      _tag: "InviteNotFound",
    });
    expect(deadAccept.status).toBe(404);
  });

  it("keeps the Friendships made through the old token", async () => {
    await expect(friendsOf(erin.cookie)).resolves.toStrictEqual([
      { displayName: "Bob", id: bob.id },
    ]);
  });
});

describe("/api/friends and /api/invites, listing and Sessions", () => {
  it("lists a User with no Friends as none", async () => {
    const frank = await signUp("Frank");

    await expect(friendsOf(frank.cookie)).resolves.toStrictEqual([]);
  });

  it.each([
    ["list Friends", get("/friends")],
    ["read a Friend", get("/friends/alice")],
    ["read the Invite link", get("/friends/invite-link")],
    ["regenerate the Invite link", post("/friends/invite-link")],
    ["accept an invite", post("/invites/AAAAAAAAAAAAAAAAAAAAAA/accept")],
  ])("refuses to %s without a Session", async (_action, req) => {
    const response = await handler(req);

    expect(response.status).toBe(401);
  });
});
