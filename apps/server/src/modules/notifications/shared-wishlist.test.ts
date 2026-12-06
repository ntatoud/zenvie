import { Layer, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { Circle } from "@zenvie/contracts/circles/circle";
import {
  Notification,
  UnreadCount,
} from "@zenvie/contracts/notifications/notification";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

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
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeList = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(Notification))
);

const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));
const decodeCount = Schema.decodeUnknownSync(UnreadCount);
const decodeCircle = Schema.decodeUnknownSync(Schema.toCodecJson(Circle));

const { handler, dispose } = lazyWebHandler(() =>
  HttpRouter.toWebHandler(
    AppLayer.pipe(Layer.provide([TestDatabase, TestEnv, TestEmails])),
    { disableLogger: true }
  )
);

let users = 0;

/** A new User, their Handle unique to the file. */
const signUp = async (name: string): Promise<TestUser> => {
  users += 1;

  return await signUpUser(handler, `${name}_${users}`, name);
};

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
  const response = await handler(request("GET", "/notifications", user.cookie));
  expect(response.status).toBe(200);

  return decodeList(await response.json()).flatMap((notification) =>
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
  const response = await handler(
    request("GET", "/notifications/unread-count", user.cookie)
  );

  expect(response.status).toBe(200);

  return decodeCount(await response.json()).count;
};

/** A Wishlist of `owner` named `name`; `audience` left out is All Friends. */
const createWishlist = async (
  owner: TestUser,
  name: string,
  audience?: ApiBody
) => {
  const body =
    audience === undefined
      ? { currency: "EUR", name }
      : { audience, currency: "EUR", name };

  const response = await handler(
    request("POST", "/wishlists", owner.cookie, body)
  );

  expect(response.status).toBe(201);

  return decodeWishlist(await response.json()).id;
};

const setAudience = async (owner: TestUser, id: string, audience: ApiBody) => {
  const response = await handler(
    request("PUT", `/wishlists/${id}/audience`, owner.cookie, { audience })
  );

  expect(response.status).toBe(200);
};

/** A Circle of `owner` holding `member`. */
const circleOf = async (owner: TestUser, member: TestUser) => {
  const created = await handler(
    request("POST", "/circles", owner.cookie, { name: "Family" })
  );

  expect(created.status).toBe(201);
  const { id } = decodeCircle(await created.json());

  const added = await handler(
    request("PUT", `/circles/${id}/friends/${member.handle}`, owner.cookie)
  );

  expect(added.status).toBe(204);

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
  afterAll(dispose);

  it("tells every Friend when a Wishlist is created for All Friends, and no stranger", async () => {
    const { alice, bob, carol } = await ownerAndFriends();
    const stranger = await signUp("stranger");

    await createWishlist(alice, "Birthday");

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

    await createWishlist(alice, "Wedding", some([family], [bob.id]));

    await expect(sharedWithMe(bob)).resolves.toHaveLength(1);
    await expect(sharedWithMe(carol)).resolves.toHaveLength(1);
    await expect(sharedWithMe(dave)).resolves.toStrictEqual([]);
  });

  it("tells no one of an Only me Wishlist", async () => {
    const { alice, bob } = await ownerAndFriends();

    await createWishlist(alice, "Secret", ONLY_ME);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("tells the Friends a widened Audience lets in, and only them", async () => {
    const { alice, bob, carol } = await ownerAndFriends();
    const id = await createWishlist(alice, "Christmas", some([], [bob.id]));
    const [first] = await sharedWithMe(bob);

    await setAudience(alice, id, ALL_FRIENDS);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([first]);
    await expect(sharedWithMe(carol)).resolves.toStrictEqual([
      { owner: alice.handle, read: false, wishlist: "Christmas" },
    ]);
  });

  it("tells no one when the Audience narrows", async () => {
    const { alice, bob, carol } = await ownerAndFriends();
    const id = await createWishlist(alice, "Christmas", ONLY_ME);
    await setAudience(alice, id, some([], [bob.id, carol.id]));

    await setAudience(alice, id, some([], [bob.id]));

    await expect(sharedWithMe(bob)).resolves.toHaveLength(1);
    await expect(sharedWithMe(carol)).resolves.toStrictEqual([]);
  });

  it("tells no one of a Wishlist they see when a Friendship starts", async () => {
    const alice = await signUp("alice");
    await createWishlist(alice, "Birthday");
    const bob = await signUp("bob");

    await befriendUsers(handler, alice, bob);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("hides one, from the list and the count, once the Audience narrows past them", async () => {
    const { alice, bob } = await ownerAndFriends();
    const id = await createWishlist(alice, "Birthday");

    await setAudience(alice, id, ONLY_ME);

    await expect(unreadCountOf(bob)).resolves.toBe(0);
    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("hides one once the Wishlist is deleted", async () => {
    const { alice, bob } = await ownerAndFriends();
    const id = await createWishlist(alice, "Birthday");

    const deleted = await handler(
      request("DELETE", `/wishlists/${id}`, alice.cookie)
    );

    expect(deleted.status).toBe(204);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("hides one once the Friendship ends", async () => {
    const { alice, bob } = await ownerAndFriends();
    await createWishlist(alice, "Birthday");

    const ended = await handler(
      request("DELETE", `/friends/${alice.handle}`, bob.cookie)
    );

    expect(ended.status).toBe(204);

    await expect(sharedWithMe(bob)).resolves.toStrictEqual([]);
  });

  it("shows the Wishlist's name as it is now", async () => {
    const { alice, bob } = await ownerAndFriends();
    const id = await createWishlist(alice, "Birthday");

    const renamed = await handler(
      request("PUT", `/wishlists/${id}/name`, alice.cookie, { name: "30th" })
    );

    expect(renamed.status).toBe(200);

    await expect(sharedWithMe(bob)).resolves.toMatchObject([
      { wishlist: "30th" },
    ]);
  });
});
