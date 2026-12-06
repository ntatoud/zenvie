import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Friend, FriendRemoval } from "@zenvie/contracts/friends/friend";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest as request,
  befriendUsers,
  reservationSeenBy,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser as User } from "#/modules/testing/index.ts";

const decodeFriends = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(Friend))
);

const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));

const decodeWish = Schema.decodeUnknownSync(Schema.toCodecJson(OwnedWish));

const decodeRemoval = Schema.decodeUnknownSync(FriendRemoval);

const handler = testApp();

const ok = async (req: Request, status = 200) => {
  const response = await handler(req);

  expect(response.status).toBe(status);

  return response;
};

const signUp = async (displayName: string): Promise<User> =>
  await signUpUser(handler, displayName.toLowerCase(), displayName);

const befriend = async (inviter: User, invitee: User) => {
  await befriendUsers(handler, inviter, invitee);
};

const createWishlist = async (owner: User) => {
  const created = await ok(
    request("POST", "/wishlists", owner.cookie, {
      currency: "EUR",
      name: "Birthday",
    }),
    201
  );

  return decodeWishlist(await created.json()).id;
};

const addWish = async (owner: User, wishlistId: string, title: string) => {
  const response = await ok(
    request("POST", `/wishlists/${wishlistId}/wishes`, owner.cookie, {
      imageUrl: null,
      note: null,
      price: null,
      title,
      url: null,
    }),
    201
  );

  return decodeWish(await response.json()).id;
};

const reserve = async (user: User, wishId: string) => {
  await ok(
    request("POST", `/wishes/${wishId}/reservation`, user.cookie, {
      comment: null,
    }),
    201
  );
};

const removal = async (user: User, friend: User) => {
  const response = await ok(
    request("GET", `/friends/${friend.handle}/removal`, user.cookie)
  );

  return decodeRemoval(await response.json());
};

const remove = async (user: User, friend: User) =>
  await handler(request("DELETE", `/friends/${friend.handle}`, user.cookie));

const friendIdsOf = async (user: User) => {
  const response = await ok(request("GET", "/friends", user.cookie));

  return decodeFriends(await response.json()).map(({ id }) => id);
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
  await befriend(alice, bob);
  await befriend(bob, carol);

  const bobs = await createWishlist(bob);
  const alices = await createWishlist(alice);

  bike = await addWish(bob, bobs, "A bike");
  book = await addWish(bob, bobs, "A book");
  lamp = await addWish(bob, bobs, "A lamp");
  kite = await addWish(bob, bobs, "A kite");
  mug = await addWish(alice, alices, "A mug");

  await reserve(alice, bike);
  await reserve(alice, book);
  await reserve(alice, lamp);
  await reserve(bob, mug);
  await reserve(carol, kite);

  await ok(
    request("POST", `/wishes/${book}/archive`, bob.cookie, {
      reason: "Received",
    })
  );
  await ok(request("DELETE", `/wishes/${lamp}`, bob.cookie), 204);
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
    const preview = await handler(
      request("GET", `/friends/${bob.handle}/removal`, dave.cookie)
    );

    const removed = await remove(dave, bob);

    const nobody = await handler(
      request("DELETE", "/friends/nobody", alice.cookie)
    );

    const notAHandle = await handler(
      request("DELETE", "/friends/%00", alice.cookie)
    );

    expect(
      [preview, removed, nobody, notAHandle].map(({ status }) => status)
    ).toStrictEqual([404, 404, 404, 404]);
    await expect(friendIdsOf(bob)).resolves.toContain(alice.id);
  });
});

describe("once Alice removes Bob", () => {
  let removedStatus = 0;

  beforeAll(async () => {
    ({ status: removedStatus } = await remove(alice, bob));
  });

  it("answers 204, with no body", () => {
    expect(removedStatus).toBe(204);
  });

  it("leaves neither in the other's Friends, nor their Wishlist in reach", async () => {
    await expect(friendIdsOf(alice)).resolves.not.toContain(bob.id);
    await expect(friendIdsOf(bob)).resolves.not.toContain(alice.id);

    const wishlist = await handler(
      request("GET", `/friends/${bob.handle}/wishlists`, alice.cookie)
    );

    expect(wishlist.status).toBe(404);
  });

  it("answers 404 to removing them again, from either side", async () => {
    const again = await remove(alice, bob);
    const back = await remove(bob, alice);

    expect([again.status, back.status]).toStrictEqual([404, 404]);
  });

  it("keeps the Reservations of Bob's other Friends", async () => {
    await expect(
      reservationSeenBy(handler, carol, bob.handle, kite)
    ).resolves.toMatchObject({
      reserver: { id: carol.id },
    });
  });

  it("brings back no Reservation, either way, when they become Friends again", async () => {
    await befriend(bob, alice);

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

    await ok(request("DELETE", `/wishes/${book}/archive`, bob.cookie));

    await expect(
      reservationSeenBy(handler, alice, bob.handle, book)
    ).resolves.toBeNull();
  });
});

describe("removing a Friend, without a Session", () => {
  it.each([
    ["preview removing a Friend", request("GET", "/friends/bob/removal")],
    ["remove a Friend", request("DELETE", "/friends/bob")],
  ])("refuses to %s without a Session", async (_action, req) => {
    const response = await handler(req);

    expect(response.status).toBe(401);
  });
});
