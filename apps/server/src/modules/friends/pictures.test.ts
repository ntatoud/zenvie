import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Friend, Invite, InviteLink } from "@zenvie/contracts/friends/friend";
import { FriendWishlistList } from "@zenvie/contracts/wishlists/friend-wishlist";

import {
  befriendUsers,
  bodyOf,
  callAs,
  setProfilePicture,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser } from "#/modules/testing/index.ts";

const handler = testApp();

const listedPictureHash = async (viewer: TestUser, friend: TestUser) => {
  const friends = await bodyOf(
    Schema.Array(Friend),
    callAs(handler, viewer, "GET", "/friends")
  );

  return friends.find(({ id }) => id === friend.id)?.pictureHash;
};

const friendPictureHash = async (viewer: TestUser, friend: TestUser) => {
  const read = await bodyOf(
    Friend,
    callAs(handler, viewer, "GET", `/friends/${friend.handle}`)
  );

  return read.pictureHash;
};

const ownerPictureHash = async (viewer: TestUser, friend: TestUser) => {
  const { owner } = await bodyOf(
    FriendWishlistList,
    callAs(handler, viewer, "GET", `/friends/${friend.handle}/wishlists`)
  );

  return owner.pictureHash;
};

/** The inviter's picture hash, read without a Session. */
const inviterPictureHash = async (inviter: TestUser) => {
  const { token } = await bodyOf(
    InviteLink,
    callAs(handler, inviter, "GET", "/friends/invite-link")
  );

  const invite = await bodyOf(
    Invite,
    callAs(handler, undefined, "GET", `/invites/${token}`)
  );

  return invite.inviter.pictureHash;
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
