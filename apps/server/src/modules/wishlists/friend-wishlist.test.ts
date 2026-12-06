import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { OpenedFriendWishlist } from "@zenvie/contracts/wishlists/friend-wishlist";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest as request,
  befriendUsers,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeFriendWishlist = Schema.decodeUnknownSync(
  Schema.toCodecJson(OpenedFriendWishlist)
);

const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));

const decodeWish = Schema.decodeUnknownSync(Schema.toCodecJson(OwnedWish));

const decodeTagged = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

const NO_HANDLE = "nobody_here";

const wish = (title: string) => ({
  imageUrl: null,
  note: null,
  price: null,
  title,
  url: null,
});

const handler = testApp();

const signUp = async (displayName: string) =>
  await signUpUser(handler, displayName.toLowerCase(), displayName);

const createWishlist = async (cookie: string, name: string) => {
  const response = await handler(
    request("POST", "/wishlists", cookie, { currency: "JPY", name })
  );

  expect(response.status).toBe(201);

  const { id } = decodeWishlist(await response.json());

  return id;
};

const addWish = async (cookie: string, wishlistId: string, body: ApiBody) => {
  const response = await handler(
    request("POST", `/wishlists/${wishlistId}/wishes`, cookie, body)
  );

  expect(response.status).toBe(201);

  const { id } = decodeWish(await response.json());

  return id;
};

const read = async (
  cookie: string | undefined,
  handle: string,
  wishlistId: string
) =>
  await handler(
    request("GET", `/friends/${handle}/wishlists/${wishlistId}`, cookie)
  );

const readOk = async (cookie: string, handle: string, wishlistId: string) => {
  const response = await read(cookie, handle, wishlistId);

  expect(response.status).toBe(200);

  return decodeFriendWishlist(await response.json());
};

/** The status and error tag of a read. */
const answerTo = async (cookie: string, handle: string, wishlistId: string) => {
  const response = await read(cookie, handle, wishlistId);
  const { _tag: tag } = decodeTagged(await response.json());

  return { status: response.status, tag };
};

const statusOf = async (method: string, path: string, cookie: string) => {
  const response = await handler(request(method, path, cookie));

  return response.status;
};

let alice: TestUser = { cookie: "", email: "", handle: "", id: "" };
let bob: TestUser = { cookie: "", email: "", handle: "", id: "" };
let carol: TestUser = { cookie: "", email: "", handle: "", id: "" };
let aliceWishlistId = "";

const setUp = async () => {
  alice = await signUp("Alice");
  bob = await signUp("Bob");
  carol = await signUp("Carol");
  await befriendUsers(handler, alice, bob);
  aliceWishlistId = await createWishlist(alice.cookie, "Birthday");
};

describe("/api/friends/:handle/wishlists/:id", () => {
  beforeAll(setUp);

  it("gives a Friend the Owner's name, the Wishlist and its Wishes, newest first, none reserved", async () => {
    const bike = await addWish(alice.cookie, aliceWishlistId, {
      imageUrl: "https://example.com/bike.jpg",
      note: "The blue one",
      price: 25_000,
      title: "A bike",
      url: "https://example.com/bike",
    });

    const book = await addWish(alice.cookie, aliceWishlistId, wish("A book"));

    const seen = await readOk(bob.cookie, alice.handle, aliceWishlistId);

    expect(seen.owner).toStrictEqual({
      displayName: "Alice",
      handle: "alice",
      id: alice.id,
      pictureHash: null,
    });
    expect(seen.wishlist).toMatchObject({
      currency: "JPY",
      id: aliceWishlistId,
      name: "Birthday",
    });
    expect(
      seen.wishlist.wishes.map(({ id, reservation }) => ({ id, reservation }))
    ).toStrictEqual([
      { id: book, reservation: null },
      { id: bike, reservation: null },
    ]);
    expect(seen.wishlist.wishes[1]).toMatchObject({
      imageUrl: "https://example.com/bike.jpg",
      note: "The blue one",
      price: 25_000,
      title: "A bike",
      url: "https://example.com/bike",
    });
  });
});

describe("/api/friends/:handle/wishlists/:id, who reads it", () => {
  it("works both ways: the invitee is the inviter's Friend too", async () => {
    const bobWishlistId = await createWishlist(bob.cookie, "Housewarming");

    const seen = await readOk(alice.cookie, bob.handle, bobWishlistId);

    expect(seen.owner).toStrictEqual({
      displayName: "Bob",
      handle: "bob",
      id: bob.id,
      pictureHash: null,
    });
    expect(seen.wishlist).toMatchObject({ id: bobWishlistId, wishes: [] });
  });

  it("leaves archived and deleted Wishes out", async () => {
    const archived = await addWish(alice.cookie, aliceWishlistId, wish("Old"));
    const deleted = await addWish(alice.cookie, aliceWishlistId, wish("Gone"));

    const archiving = await handler(
      request("POST", `/wishes/${archived}/archive`, alice.cookie, {
        reason: "Received",
      })
    );

    expect(archiving.status).toBe(200);
    await expect(
      statusOf("DELETE", `/wishes/${deleted}`, alice.cookie)
    ).resolves.toBe(204);

    const { wishlist } = await readOk(
      bob.cookie,
      alice.handle,
      aliceWishlistId
    );

    const ids = wishlist.wishes.map(({ id }) => id);

    expect(ids).toHaveLength(2);
    expect(ids).not.toContain(archived);
    expect(ids).not.toContain(deleted);
  });
});

describe("/api/friends/:handle/wishlists/:id, its Handle and Session", () => {
  it("reads a Handle in any letter case", async () => {
    const seen = await readOk(bob.cookie, "ALICE", aliceWishlistId);

    expect(seen.owner.id).toBe(alice.id);
  });

  it("answers the same 404 to a stranger, to the Owner, and for an unknown or malformed Handle", async () => {
    const notFound = { status: 404, tag: "FriendNotFound" };

    await expect(
      answerTo(carol.cookie, alice.handle, aliceWishlistId)
    ).resolves.toStrictEqual(notFound);
    await expect(
      answerTo(alice.cookie, alice.handle, aliceWishlistId)
    ).resolves.toStrictEqual(notFound);
    await expect(
      answerTo(bob.cookie, NO_HANDLE, aliceWishlistId)
    ).resolves.toStrictEqual(notFound);
    await expect(
      answerTo(bob.cookie, "not a handle!", aliceWishlistId)
    ).resolves.toStrictEqual(notFound);
  });

  it("answers 401 without a Session", async () => {
    const response = await read(undefined, alice.handle, aliceWishlistId);

    expect(response.status).toBe(401);
  });
});

describe("/api/friends/:handle/wishlists/:id, a deleted Wishlist", () => {
  it("answers 404 once the Friend's Wishlist is deleted", async () => {
    const dave = await signUp("Dave");
    await befriendUsers(handler, dave, bob);
    const daveWishlistId = await createWishlist(dave.cookie, "Christmas");
    await addWish(dave.cookie, daveWishlistId, wish("A scarf"));

    await expect(
      statusOf("DELETE", `/wishlists/${daveWishlistId}`, dave.cookie)
    ).resolves.toBe(204);

    await expect(
      answerTo(bob.cookie, dave.handle, daveWishlistId)
    ).resolves.toStrictEqual({ status: 404, tag: "FriendNotFound" });
  });
});
