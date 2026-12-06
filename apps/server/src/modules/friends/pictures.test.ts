import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Friend, Invite, InviteLink } from "@zenvie/contracts/friends/friend";
import { FriendWishlistList } from "@zenvie/contracts/wishlists/friend-wishlist";

import {
  apiRequest,
  befriendUsers,
  setProfilePicture,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser } from "#/modules/testing/index.ts";

const handler = testApp();

const decodeFriends = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(Friend))
);

const decodeFriend = Schema.decodeUnknownSync(Schema.toCodecJson(Friend));

const decodeFriendWishlists = Schema.decodeUnknownSync(
  Schema.toCodecJson(FriendWishlistList)
);

const decodeInvite = Schema.decodeUnknownSync(Invite);
const decodeInviteLink = Schema.decodeUnknownSync(InviteLink);

/** The JSON of a GET of `path`, after checking it answered 200. */
const read = async (path: string, cookie?: string) => {
  const response = await handler(apiRequest("GET", path, cookie));
  expect(response.status).toBe(200);

  const body: unknown = await response.json();

  return body;
};

const listedPictureHash = async (viewer: TestUser, friend: TestUser) =>
  decodeFriends(await read("/friends", viewer.cookie)).find(
    ({ id }) => id === friend.id
  )?.pictureHash;

const friendPictureHash = async (viewer: TestUser, friend: TestUser) =>
  decodeFriend(await read(`/friends/${friend.handle}`, viewer.cookie))
    .pictureHash;

const ownerPictureHash = async (viewer: TestUser, friend: TestUser) =>
  decodeFriendWishlists(
    await read(`/friends/${friend.handle}/wishlists`, viewer.cookie)
  ).owner.pictureHash;

/** The inviter's picture hash, read without a Session. */
const inviterPictureHash = async (inviter: TestUser) => {
  const { token } = decodeInviteLink(
    await read("/friends/invite-link", inviter.cookie)
  );

  return decodeInvite(await read(`/invites/${token}`)).inviter.pictureHash;
};

let pia: TestUser;
let noah: TestUser;
let piaHash: string;

describe("Profile pictures of Friends and inviters", () => {
  beforeAll(async () => {
    pia = await signUpUser(handler, "pia", "Pia");
    noah = await signUpUser(handler, "noah", "Noah");
    piaHash = await setProfilePicture(handler, pia);
    await befriendUsers(handler, pia, noah);
  });

  it("lists each Friend with their picture's hash, null for none", async () => {
    await expect(listedPictureHash(noah, pia)).resolves.toBe(piaHash);
    await expect(listedPictureHash(pia, noah)).resolves.toBeNull();
  });

  it("answers one Friend with their picture's hash, null for none", async () => {
    await expect(friendPictureHash(noah, pia)).resolves.toBe(piaHash);
    await expect(friendPictureHash(pia, noah)).resolves.toBeNull();
  });

  it("answers a Friend's Wishlists with their picture's hash, null for none", async () => {
    await expect(ownerPictureHash(noah, pia)).resolves.toBe(piaHash);
    await expect(ownerPictureHash(pia, noah)).resolves.toBeNull();
  });

  it("answers the inviter's picture hash to a visitor with no Session, null for none", async () => {
    await expect(inviterPictureHash(pia)).resolves.toBe(piaHash);
    await expect(inviterPictureHash(noah)).resolves.toBeNull();
  });
});
