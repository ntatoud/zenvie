import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  Notification,
  UnreadCount,
} from "@zenvie/contracts/notifications/notification";

import {
  befriendUsers,
  bodyOf,
  callAs,
  createCircle,
  createWishlist,
  signUpNext,
  statusOf,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const handler = testApp();

const signUp = async (name: string) => await signUpNext(handler, name, name);

/** An Owner and two of their Friends, before any Wishlist. */
const ownerAndFriends = async () => {
  const alice = await signUp("alice");
  const bob = await signUp("bob");
  const carol = await signUp("carol");
  await befriendUsers(handler, alice, bob);
  await befriendUsers(handler, alice, carol);

  return { alice, bob, carol };
};

/** The shared Wishlist Notifications of `user`, each as what it shows. */
const sharedWithMe = async (user: TestUser) => {
  const notifications = await bodyOf(
    Schema.Array(Notification),
    callAs(handler, user, "GET", "/notifications")
  );

  return notifications.flatMap((notification) =>
    notification.kind === "shared-wishlist"
      ? [
          {
            owner: notification.owner.handle,
            read: notification.read,
            wishlist: notification.wishlist.name,
          },
        ]
      : []
  );
};

const unreadCountOf = async (user: TestUser) => {
  const { count } = await bodyOf(
    UnreadCount,
    callAs(handler, user, "GET", "/notifications/unread-count")
  );

  return count;
};

/** A Wishlist of `owner` named `name`; `audience` left out is All Friends. */
const wishlistOf = async (
  owner: TestUser,
  name: string,
  audience?: ApiBody
) => {
  const { id } = await createWishlist(
    handler,
    owner,
    audience === undefined ? { name } : { audience, name }
  );

  return id;
};

/** A call by `user` that must answer `status`. */
const expectStatus = async (
  status: number,
  user: TestUser,
  method: string,
  path: string,
  body?: ApiBody
) => {
  await expect(
    statusOf(callAs(handler, user, method, path, body))
  ).resolves.toBe(status);
};

const setAudience = async (owner: TestUser, id: string, audience: ApiBody) => {
  await expectStatus(200, owner, "PUT", `/wishlists/${id}/audience`, {
    audience,
  });
};

/** A Circle of `owner` holding `member`. */
const circleOf = async (owner: TestUser, member: TestUser) => {
  const { id } = await createCircle(handler, owner, "Family");

  await expectStatus(
    204,
    owner,
    "PUT",
    `/circles/${id}/friends/${member.handle}`
  );

  return id;
};

const ONLY_ME = { kind: "only-me" };

const ALL_FRIENDS = { kind: "all-friends" };

const some = (circleIds: readonly string[], friendIds: readonly string[]) => ({
  circleIds,
  friendIds,
  kind: "some",
});

describe("/api/notifications, a shared Wishlist", () => {
  it("tells every Friend when a Wishlist is created for All Friends, and no stranger", async () => {
    const { alice, bob, carol } = await ownerAndFriends();
    const stranger = await signUp("stranger");

    await wishlistOf(alice, "Birthday");

    const shared = [{ owner: alice.handle, read: false, wishlist: "Birthday" }];
    await expect(sharedWithMe(bob)).resolves.toStrictEqual(shared);
    await expect(sharedWithMe(carol)).resolves.toStrictEqual(shared);
    await expect(sharedWithMe(alice)).resolves.toStrictEqual([]);
    await expect(sharedWithMe(stranger)).resolves.toStrictEqual([]);
  });

  it("tells only the Friends a Some names, by name or Circle", async () => {
    const { alice, bob, carol } = await ownerAndFriends();
    const dave = await signUp("dave");
    await befriendUsers(handler, alice, dave);
    const family = await circleOf(alice, carol);

    await wishlistOf(alice, "Wedding", some([family], [bob.id]));

    await expect(sharedWithMe(bob)).resolves.toHaveLength(1);
    await expect(sharedWithMe(carol)).resolves.toHaveLength(1);
    await expect(sharedWithMe(dave)).resolves.toStrictEqual([]);
  });

  it("tells no one of an Only me Wishlist", async () => {
    const { alice, bob } = await ownerAndFriends();

    await wishlistOf(alice, "Secret", ONLY_ME);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("tells the Friends a widened Audience lets in, and only them", async () => {
    const { alice, bob, carol } = await ownerAndFriends();
    const id = await wishlistOf(alice, "Christmas", some([], [bob.id]));
    const [first] = await sharedWithMe(bob);

    await setAudience(alice, id, ALL_FRIENDS);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([first]);
    await expect(sharedWithMe(carol)).resolves.toStrictEqual([
      { owner: alice.handle, read: false, wishlist: "Christmas" },
    ]);
  });

  it("tells no one when the Audience narrows", async () => {
    const { alice, bob, carol } = await ownerAndFriends();
    const id = await wishlistOf(alice, "Christmas", ONLY_ME);
    await setAudience(alice, id, some([], [bob.id, carol.id]));

    await setAudience(alice, id, some([], [bob.id]));

    await expect(sharedWithMe(bob)).resolves.toHaveLength(1);
    await expect(sharedWithMe(carol)).resolves.toStrictEqual([]);
  });

  it("tells no one of a Wishlist they see when a Friendship starts", async () => {
    const alice = await signUp("alice");
    await wishlistOf(alice, "Birthday");
    const bob = await signUp("bob");

    await befriendUsers(handler, alice, bob);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("hides one, from the list and the count, once the Audience narrows past them", async () => {
    const { alice, bob } = await ownerAndFriends();
    const id = await wishlistOf(alice, "Birthday");

    await setAudience(alice, id, ONLY_ME);

    await expect(unreadCountOf(bob)).resolves.toBe(0);
    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("hides one once the Wishlist is deleted", async () => {
    const { alice, bob } = await ownerAndFriends();
    const id = await wishlistOf(alice, "Birthday");

    await expectStatus(204, alice, "DELETE", `/wishlists/${id}`);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("hides one once the Friendship ends", async () => {
    const { alice, bob } = await ownerAndFriends();
    await wishlistOf(alice, "Birthday");

    await expectStatus(204, bob, "DELETE", `/friends/${alice.handle}`);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("shows the Wishlist's name as it is now", async () => {
    const { alice, bob } = await ownerAndFriends();
    const id = await wishlistOf(alice, "Birthday");

    await expectStatus(200, alice, "PUT", `/wishlists/${id}/name`, {
      name: "30th",
    });

    await expect(sharedWithMe(bob)).resolves.toMatchObject([
      { wishlist: "30th" },
    ]);
  });
});
