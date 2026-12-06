import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Friend, FriendRemoval } from "@zenvie/contracts/friends/friend";

import {
  addWish,
  befriendUsers,
  bodyOf,
  callAs,
  createWishlist,
  reservationSeenBy,
  signUpUser,
  statusOf,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser as User } from "#/modules/testing/index.ts";

const handler = testApp();

const ok = async (user: User, method: string, path: string, status = 200) => {
  await expect(statusOf(callAs(handler, user, method, path))).resolves.toBe(
    status
  );
};

const signUp = async (displayName: string): Promise<User> =>
  await signUpUser(handler, displayName.toLowerCase(), displayName);

const wishOf = async (owner: User, wishlistId: string, title: string) => {
  const wish = await addWish(handler, owner, wishlistId, { title });

  return wish.id;
};

const reserve = async (user: User, wishId: string) => {
  const response = await callAs(
    handler,
    user,
    "POST",
    `/wishes/${wishId}/reservation`,
    { comment: null }
  );

  expect(response.status).toBe(201);
};

const removal = async (user: User, friend: User) =>
  await bodyOf(
    FriendRemoval,
    callAs(handler, user, "GET", `/friends/${friend.handle}/removal`)
  );

const remove = async (user: User, path: string) =>
  await statusOf(callAs(handler, user, "DELETE", path));

const friendIdsOf = async (user: User) => {
  const friends = await bodyOf(
    Schema.Array(Friend),
    callAs(handler, user, "GET", "/friends")
  );

  return friends.map(({ id }) => id);
};

let alice: User;
let bob: User;
let carol: User;
let dave: User;

// Bob's Wishes that Alice reserved: one live, one he archives, one he deletes.
let bike = "";
let book = "";
let lamp = "";

// Alice's Wish that Bob reserved.
let mug = "";

// Bob's Wish that Carol, his other Friend, reserved.
let kite = "";

const setUp = async () => {
  alice = await signUp("Alice");
  bob = await signUp("Bob");
  carol = await signUp("Carol");
  // Dave is nobody's Friend.
  dave = await signUp("Dave");
  await befriendUsers(handler, alice, bob);
  await befriendUsers(handler, bob, carol);

  const { id: bobs } = await createWishlist(handler, bob);
  const { id: alices } = await createWishlist(handler, alice);

  bike = await wishOf(bob, bobs, "A bike");
  book = await wishOf(bob, bobs, "A book");
  lamp = await wishOf(bob, bobs, "A lamp");
  kite = await wishOf(bob, bobs, "A kite");
  mug = await wishOf(alice, alices, "A mug");

  await reserve(alice, bike);
  await reserve(alice, book);
  await reserve(alice, lamp);
  await reserve(bob, mug);
  await reserve(carol, kite);

  const archived = await callAs(
    handler,
    bob,
    "POST",
    `/wishes/${book}/archive`,
    { reason: "Received" }
  );

  expect(archived.status).toBe(200);
  await ok(bob, "DELETE", `/wishes/${lamp}`, 204);
};

describe("removing a Friend", () => {
  beforeAll(setUp);

  it("counts only the caller's own Reservations on the Friend's Wishes, archived and deleted ones included", async () => {
    await expect(removal(alice, bob)).resolves.toStrictEqual({
      reservations: 3,
    });
    await expect(removal(bob, alice)).resolves.toStrictEqual({
      reservations: 1,
    });
  });

  it("answers 404 to a User who is not the Friend's Friend, and removes nothing", async () => {
    const statuses = await Promise.all([
      statusOf(callAs(handler, dave, "GET", `/friends/${bob.handle}/removal`)),
      remove(dave, `/friends/${bob.handle}`),
      remove(alice, "/friends/nobody"),
      remove(alice, "/friends/%00"),
    ]);

    expect(statuses).toStrictEqual([404, 404, 404, 404]);
    await expect(friendIdsOf(bob)).resolves.toContain(alice.id);
  });
});

describe("once Alice removes Bob", () => {
  let removedStatus = 0;

  beforeAll(async () => {
    removedStatus = await remove(alice, `/friends/${bob.handle}`);
  });

  it("answers 204, with no body", () => {
    expect(removedStatus).toBe(204);
  });

  it("leaves neither in the other's Friends, nor their Wishlist in reach", async () => {
    await expect(friendIdsOf(alice)).resolves.not.toContain(bob.id);
    await expect(friendIdsOf(bob)).resolves.not.toContain(alice.id);

    await expect(
      statusOf(
        callAs(handler, alice, "GET", `/friends/${bob.handle}/wishlists`)
      )
    ).resolves.toBe(404);
  });

  it("answers 404 to removing them again, from either side", async () => {
    await expect(remove(alice, `/friends/${bob.handle}`)).resolves.toBe(404);
    await expect(remove(bob, `/friends/${alice.handle}`)).resolves.toBe(404);
  });

  it("keeps the Reservations of Bob's other Friends", async () => {
    await expect(
      reservationSeenBy(handler, carol, bob.handle, kite)
    ).resolves.toMatchObject({
      reserver: { id: carol.id },
    });
  });

  it("brings back no Reservation, either way, when they become Friends again", async () => {
    await befriendUsers(handler, bob, alice);

    await expect(removal(alice, bob)).resolves.toStrictEqual({
      reservations: 0,
    });
    await expect(removal(bob, alice)).resolves.toStrictEqual({
      reservations: 0,
    });
    await expect(
      reservationSeenBy(handler, alice, bob.handle, bike)
    ).resolves.toBeNull();
    await expect(
      reservationSeenBy(handler, bob, alice.handle, mug)
    ).resolves.toBeNull();

    await ok(bob, "DELETE", `/wishes/${book}/archive`);

    await expect(
      reservationSeenBy(handler, alice, bob.handle, book)
    ).resolves.toBeNull();
  });
});

describe("removing a Friend, without a Session", () => {
  it.each([
    ["preview removing a Friend", "GET", "/friends/bob/removal"],
    ["remove a Friend", "DELETE", "/friends/bob"],
  ])("refuses to %s without a Session", async (_action, method, path) => {
    await expect(
      statusOf(callAs(handler, undefined, method, path))
    ).resolves.toBe(401);
  });
});
