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
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

const handler = testApp();

const listedPictureUrl = async (viewer: TestUser, friend: TestUser) => {
  const friends = await bodyOf(
    Schema.Array(Friend),
    callAs(handler, viewer, "GET", "/friends")
  );

  return friends.find(({ id }) => id === friend.id)?.pictureUrl;
};

const friendPictureUrl = async (viewer: TestUser, friend: TestUser) => {
  const read = await bodyOf(
    Friend,
    callAs(handler, viewer, "GET", `/friends/${friend.handle}`)
  );

  return read.pictureUrl;
};

const ownerPictureUrl = async (viewer: TestUser, friend: TestUser) => {
  const { owner } = await bodyOf(
    FriendWishlistList,
    callAs(handler, viewer, "GET", `/friends/${friend.handle}/wishlists`)
  );

  return owner.pictureUrl;
};

const inviterPictureUrl = async (inviter: TestUser) => {
  const { token } = await bodyOf(
    InviteLink,
    callAs(handler, inviter, "GET", "/friends/invite-link")
  );

  const invite = await bodyOf(
    Invite,
    callAs(handler, undefined, "GET", `/invites/${token}`)
  );

  return invite.inviter.pictureUrl;
};

let pia: TestUser;
let noah: TestUser;
let piaUrl: string;

describe("Profile pictures of Friends and inviters", () => {
  beforeAll(async () => {
    pia = await signUpUser(handler, "pia", "Pia");
    noah = await signUpUser(handler, "noah", "Noah");
    piaUrl = await setProfilePicture(handler, pia);
    await befriendUsers(handler, pia, noah);
  });

  it("lists each Friend with their picture's URL, null for none", async () => {
    await expect(listedPictureUrl(noah, pia)).resolves.toBe(piaUrl);
    await expect(listedPictureUrl(pia, noah)).resolves.toBeNull();
  });

  it("answers one Friend with their picture's URL, null for none", async () => {
    await expect(friendPictureUrl(noah, pia)).resolves.toBe(piaUrl);
    await expect(friendPictureUrl(pia, noah)).resolves.toBeNull();
  });

  it("answers a Friend's Wishlists with their picture's URL, null for none", async () => {
    await expect(ownerPictureUrl(noah, pia)).resolves.toBe(piaUrl);
    await expect(ownerPictureUrl(pia, noah)).resolves.toBeNull();
  });

  it("answers the inviter's picture URL to a visitor with no Session, null for none", async () => {
    await expect(inviterPictureUrl(pia)).resolves.toBe(piaUrl);
    await expect(inviterPictureUrl(noah)).resolves.toBeNull();
  });
});
