import { createHash } from "node:crypto";

import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { DataExport } from "@zenvie/contracts/auth/data-export";
import { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";
import {
  FriendSecretWish,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { ReservedGroup } from "@zenvie/contracts/wishlists/reserved";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import {
  addWish,
  befriendUsers,
  bodyOf,
  callAs,
  createWishlist,
  FILES_URL,
  PROFILE_PICTURE,
  pictureRequest,
  recordedFiles,
  refusalOf,
  setWishPicture,
  signUpNext,
  statusOf,
  TEST_PASSWORD,
  testApp,
  wishPicturePath,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";
import { extendedWebp } from "#/test/webp.ts";

const files = recordedFiles();

const handler = testApp(undefined, { files: files.layer });

const ANOTHER_PICTURE = extendedWebp(1200, 800);

const keyOf = (wishId: string, picture: Uint8Array) =>
  `wish/${wishId}/${createHash("sha256").update(picture).digest("hex").slice(0, 32)}.webp`;

const urlOf = (wishId: string, picture: Uint8Array) =>
  `${FILES_URL}/${keyOf(wishId, picture)}`;

const deletesOf = (wishId: string) =>
  files.deleted.filter(({ key }) => key.startsWith(`wish/${wishId}/`));

const deleted = (wishId: string, picture = PROFILE_PICTURE) => [
  { key: keyOf(wishId, picture), referenced: false },
];

const newUser = async () => await signUpNext(handler, "wish_picture");

const ownWish = async (owner: TestUser) => {
  const wishlist = await createWishlist(handler, owner);
  const wish = await addWish(handler, owner, wishlist.id);

  return { wishId: wish.id, wishlistId: wishlist.id };
};

const putPicture = async (
  user: TestUser | undefined,
  wishId: string,
  body: Uint8Array<ArrayBuffer>,
  secret = false
) =>
  await handler(
    pictureRequest(user?.cookie, wishPicturePath(wishId, secret), body)
  );

const removePicture = async (
  user: TestUser | undefined,
  wishId: string,
  secret = false
) => await callAs(handler, user, "DELETE", wishPicturePath(wishId, secret));

const ownedWishes = async (owner: TestUser, wishlistId: string) =>
  await bodyOf(
    Schema.Array(OwnedWish),
    callAs(handler, owner, "GET", `/wishlists/${wishlistId}/wishes`)
  );

const pictureOf = async (owner: TestUser, wishlistId: string) => {
  const [wish] = await ownedWishes(owner, wishlistId);

  return wish?.pictureUrl;
};

const openAs = async (viewer: TestUser, owner: TestUser, wishlistId: string) =>
  await bodyOf(
    OpenedFriendWishlist,
    callAs(
      handler,
      viewer,
      "GET",
      `/friends/${owner.handle}/wishlists/${wishlistId}`
    )
  );

const reservedPictureOf = async (reserver: TestUser, wishId: string) => {
  const reserved = await callAs(
    handler,
    reserver,
    "POST",
    `/wishes/${wishId}/reservation`,
    { comment: null }
  );

  expect(reserved.status).toBe(201);

  const groups = await bodyOf(
    Schema.Array(ReservedGroup),
    callAs(handler, reserver, "GET", "/reservations")
  );

  return groups
    .flatMap(({ reservations }) => reservations)
    .find((reservation) => reservation.wishId === wishId)?.pictureUrl;
};

const exportOf = async (user: TestUser) =>
  await bodyOf(
    DataExport,
    callAs(handler, user, "POST", "/me/export", { password: TEST_PASSWORD })
  );

const addSecretWish = async (
  friend: TestUser,
  owner: TestUser,
  wishlistId: string
) =>
  await bodyOf(
    FriendSecretWish,
    callAs(
      handler,
      friend,
      "POST",
      `/friends/${owner.handle}/wishlists/${wishlistId}/secret-wishes`,
      {
        imageUrl: null,
        note: null,
        price: null,
        reserve: false,
        title: "A secret",
        url: null,
      }
    ),
    201
  );

const secretSetup = async () => {
  const owner = await newUser();
  const adder = await newUser();
  const other = await newUser();
  await befriendUsers(handler, owner, adder);
  await befriendUsers(handler, owner, other);
  const { wishlistId } = await ownWish(owner);
  const secret = await addSecretWish(adder, owner, wishlistId);

  return { adder, other, owner, secretId: secret.id, wishlistId };
};

describe("Wish pictures of an Owner's Wish", () => {
  it("gives a new Wish no picture", async () => {
    const owner = await newUser();
    const { wishlistId } = await ownWish(owner);

    await expect(pictureOf(owner, wishlistId)).resolves.toBeNull();
  });

  it("stores the picture at a key of its Wish and its hash, and answers its URL, which the Wish answers too", async () => {
    const owner = await newUser();
    const { wishId, wishlistId } = await ownWish(owner);

    const url = await setWishPicture(handler, owner, wishId);

    expect(url).toBe(urlOf(wishId, PROFILE_PICTURE));
    expect(files.stored.at(-1)).toStrictEqual({
      bytes: PROFILE_PICTURE,
      contentType: "image/webp",
      key: keyOf(wishId, PROFILE_PICTURE),
    });
    await expect(pictureOf(owner, wishlistId)).resolves.toBe(url);
  });

  it("changes the picture: a new URL, and the old object deleted once no Wish references it", async () => {
    const owner = await newUser();
    const { wishId, wishlistId } = await ownWish(owner);

    await setWishPicture(handler, owner, wishId);

    const changed = await setWishPicture(handler, owner, wishId, {
      body: ANOTHER_PICTURE,
    });

    expect(changed).toBe(urlOf(wishId, ANOTHER_PICTURE));
    await expect(pictureOf(owner, wishlistId)).resolves.toBe(changed);
    expect(deletesOf(wishId)).toStrictEqual([
      { key: keyOf(wishId, PROFILE_PICTURE), referenced: false },
    ]);
  });

  it("deletes nothing when the same picture is set again", async () => {
    const owner = await newUser();
    const { wishId } = await ownWish(owner);

    await setWishPicture(handler, owner, wishId);
    await setWishPicture(handler, owner, wishId);

    expect(deletesOf(wishId)).toStrictEqual([]);
  });

  it("removes the picture, and deletes its object", async () => {
    const owner = await newUser();
    const { wishId, wishlistId } = await ownWish(owner);
    await setWishPicture(handler, owner, wishId);

    await expect(statusOf(removePicture(owner, wishId))).resolves.toBe(204);
    await expect(pictureOf(owner, wishlistId)).resolves.toBeNull();
    expect(deletesOf(wishId)).toStrictEqual([
      { key: keyOf(wishId, PROFILE_PICTURE), referenced: false },
    ]);
  });

  it("removes nothing, and succeeds, when there is no picture", async () => {
    const owner = await newUser();
    const { wishId } = await ownWish(owner);

    await expect(statusOf(removePicture(owner, wishId))).resolves.toBe(204);
    expect(deletesOf(wishId)).toStrictEqual([]);
  });

  it("deletes the picture's object after the Wish is deleted", async () => {
    const owner = await newUser();
    const { wishId } = await ownWish(owner);
    await setWishPicture(handler, owner, wishId);

    await expect(
      statusOf(callAs(handler, owner, "DELETE", `/wishes/${wishId}`))
    ).resolves.toBe(204);
    expect(deletesOf(wishId)).toStrictEqual([
      { key: keyOf(wishId, PROFILE_PICTURE), referenced: false },
    ]);
  });

  it("keeps the picture of an archived Wish in History", async () => {
    const owner = await newUser();
    const { wishId, wishlistId } = await ownWish(owner);
    const url = await setWishPicture(handler, owner, wishId);

    const archived = await bodyOf(
      ArchivedWish,
      callAs(handler, owner, "POST", `/wishes/${wishId}/archive`, {
        reason: "Received",
      })
    );

    const history = await bodyOf(
      Schema.Array(ArchivedWish),
      callAs(handler, owner, "GET", `/wishlists/${wishlistId}/history`)
    );

    expect(archived.pictureUrl).toBe(url);
    expect(history.map(({ pictureUrl }) => pictureUrl)).toStrictEqual([url]);
  });

  it("deletes the pictures of a User's Wishes with the User", async () => {
    const owner = await newUser();
    const { wishId } = await ownWish(owner);
    await setWishPicture(handler, owner, wishId);

    await expect(
      statusOf(
        callAs(handler, owner, "POST", "/me/delete", {
          password: TEST_PASSWORD,
        })
      )
    ).resolves.toBe(204);
    expect(deletesOf(wishId)).toStrictEqual([
      { key: keyOf(wishId, PROFILE_PICTURE), referenced: false },
    ]);
  });

  it("shows the picture to a Friend who sees the Wishlist", async () => {
    const owner = await newUser();
    const friend = await newUser();
    await befriendUsers(handler, owner, friend);
    const { wishId, wishlistId } = await ownWish(owner);
    const url = await setWishPicture(handler, owner, wishId);

    const opened = await openAs(friend, owner, wishlistId);

    expect(
      opened.wishlist.wishes.map(({ pictureUrl }) => pictureUrl)
    ).toStrictEqual([url]);
  });

  it("shows the picture to the Friend who reserved the Wish, in Reserved", async () => {
    const owner = await newUser();
    const friend = await newUser();
    await befriendUsers(handler, owner, friend);
    const { wishId } = await ownWish(owner);
    const url = await setWishPicture(handler, owner, wishId);

    await expect(reservedPictureOf(friend, wishId)).resolves.toBe(url);
  });

  it("carries each Wish picture's URL in the Data export", async () => {
    const owner = await newUser();
    const { wishId } = await ownWish(owner);
    const url = await setWishPicture(handler, owner, wishId);

    const { wishlists } = await exportOf(owner);

    expect(
      wishlists.flatMap(({ wishes }) =>
        wishes.map(({ pictureUrl }) => pictureUrl)
      )
    ).toStrictEqual([url]);
  });

  it("answers 404 to another User, changing nothing", async () => {
    const owner = await newUser();
    const stranger = await newUser();
    const { wishId, wishlistId } = await ownWish(owner);
    const url = await setWishPicture(handler, owner, wishId);

    await expect(
      refusalOf(putPicture(stranger, wishId, ANOTHER_PICTURE))
    ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
    await expect(
      refusalOf(removePicture(stranger, wishId))
    ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
    await expect(pictureOf(owner, wishlistId)).resolves.toBe(url);
  });

  it("answers 401 without a Session", async () => {
    const owner = await newUser();
    const { wishId } = await ownWish(owner);

    await expect(
      statusOf(putPicture(undefined, wishId, PROFILE_PICTURE))
    ).resolves.toBe(401);
  });
});

describe("Wish pictures the server refuses", () => {
  it("refuses a body that is not a WebP, keeping the picture", async () => {
    const owner = await newUser();
    const { wishId, wishlistId } = await ownWish(owner);
    const url = await setWishPicture(handler, owner, wishId);

    await expect(
      refusalOf(
        putPicture(
          owner,
          wishId,
          new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000AVI LIST")
        )
      )
    ).resolves.toStrictEqual({ status: 415, tag: "PictureNotWebp" });
    await expect(pictureOf(owner, wishlistId)).resolves.toBe(url);
  });

  it.each([
    ["1201×800", extendedWebp(1201, 800)],
    ["800×1201", extendedWebp(800, 1201)],
  ])("refuses a WebP of %s", async (_size, body) => {
    const owner = await newUser();
    const { wishId, wishlistId } = await ownWish(owner);

    await expect(
      refusalOf(putPicture(owner, wishId, body))
    ).resolves.toStrictEqual({
      status: 422,
      tag: "PictureWrongSize",
    });
    await expect(pictureOf(owner, wishlistId)).resolves.toBeNull();
  });

  it("refuses a WebP over 400 KB", async () => {
    const owner = await newUser();
    const { wishId, wishlistId } = await ownWish(owner);

    await expect(
      refusalOf(
        putPicture(owner, wishId, extendedWebp(1200, 1200, 400 * 1024 + 1))
      )
    ).resolves.toStrictEqual({ status: 413, tag: "PictureTooLarge" });
    await expect(pictureOf(owner, wishlistId)).resolves.toBeNull();
  });

  it("takes a WebP of exactly 400 KB and 1200×1200", async () => {
    const owner = await newUser();
    const { wishId } = await ownWish(owner);

    await expect(
      setWishPicture(handler, owner, wishId, {
        body: extendedWebp(1200, 1200, 400 * 1024),
      })
    ).resolves.toBeTypeOf("string");
  });
});

describe("Wish pictures of a Secret Wish", () => {
  it("lets the Friend who added it set it, which the Friends who see the Wishlist see", async () => {
    const { adder, other, owner, secretId, wishlistId } = await secretSetup();

    const url = await setWishPicture(handler, adder, secretId, {
      secret: true,
    });

    const opened = await openAs(other, owner, wishlistId);

    expect(url).toBe(urlOf(secretId, PROFILE_PICTURE));
    expect(
      opened.wishlist.secretWishes.map(({ pictureUrl }) => pictureUrl)
    ).toStrictEqual([url]);
  });

  it("never sends its picture to the Owner", async () => {
    const { adder, owner, secretId, wishlistId } = await secretSetup();

    const url = await setWishPicture(handler, adder, secretId, {
      secret: true,
    });

    const wishes = await callAs(
      handler,
      owner,
      "GET",
      `/wishlists/${wishlistId}/wishes`
    );

    const ownerExport = await callAs(handler, owner, "POST", "/me/export", {
      password: TEST_PASSWORD,
    });

    await expect(wishes.text()).resolves.not.toContain(url);
    await expect(ownerExport.text()).resolves.not.toContain(url);
  });

  it("carries its URL in the adder's Data export", async () => {
    const { adder, secretId } = await secretSetup();

    const url = await setWishPicture(handler, adder, secretId, {
      secret: true,
    });

    const { secretWishes } = await exportOf(adder);

    expect(secretWishes.map(({ pictureUrl }) => pictureUrl)).toStrictEqual([
      url,
    ]);
  });

  it("answers 404 to another Friend, and to the Owner on either path", async () => {
    const { other, owner, secretId } = await secretSetup();

    await expect(
      refusalOf(putPicture(other, secretId, PROFILE_PICTURE, true))
    ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
    await expect(
      refusalOf(putPicture(owner, secretId, PROFILE_PICTURE, true))
    ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
    await expect(
      refusalOf(putPicture(owner, secretId, PROFILE_PICTURE))
    ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
  });

  it("removes it, and deletes the object after the Secret Wish is deleted", async () => {
    const { adder, secretId } = await secretSetup();
    await setWishPicture(handler, adder, secretId, { secret: true });
    await expect(statusOf(removePicture(adder, secretId, true))).resolves.toBe(
      204
    );

    await setWishPicture(handler, adder, secretId, {
      body: ANOTHER_PICTURE,
      secret: true,
    });
    await expect(
      statusOf(callAs(handler, adder, "DELETE", `/secret-wishes/${secretId}`))
    ).resolves.toBe(204);

    expect(deletesOf(secretId)).toStrictEqual([
      { key: keyOf(secretId, PROFILE_PICTURE), referenced: false },
      { key: keyOf(secretId, ANOTHER_PICTURE), referenced: false },
    ]);
  });
});

describe("Wish pictures of the Wishes Postgres deletes", () => {
  it("deletes the pictures of a Wishlist's Wishes, Secret Wishes included, after the Wishlist is deleted", async () => {
    const { adder, owner, secretId, wishlistId } = await secretSetup();
    const wish = await addWish(handler, owner, wishlistId);
    await setWishPicture(handler, owner, wish.id);
    await setWishPicture(handler, adder, secretId, {
      body: ANOTHER_PICTURE,
      secret: true,
    });

    await expect(
      statusOf(callAs(handler, owner, "DELETE", `/wishlists/${wishlistId}`))
    ).resolves.toBe(204);
    expect(deletesOf(wish.id)).toStrictEqual(deleted(wish.id));
    expect(deletesOf(secretId)).toStrictEqual(
      deleted(secretId, ANOTHER_PICTURE)
    );
  });

  it("deletes nothing when another User's delete of the Wishlist rolls back", async () => {
    const owner = await newUser();
    const stranger = await newUser();
    const { wishId, wishlistId } = await ownWish(owner);
    const url = await setWishPicture(handler, owner, wishId);

    await expect(
      statusOf(callAs(handler, stranger, "DELETE", `/wishlists/${wishlistId}`))
    ).resolves.toBe(404);
    expect(deletesOf(wishId)).toStrictEqual([]);
    await expect(pictureOf(owner, wishlistId)).resolves.toBe(url);
  });

  it("deletes the pictures of the Secret Wishes a User added, with the User", async () => {
    const { adder, secretId } = await secretSetup();
    await setWishPicture(handler, adder, secretId, { secret: true });

    await expect(
      statusOf(
        callAs(handler, adder, "POST", "/me/delete", {
          password: TEST_PASSWORD,
        })
      )
    ).resolves.toBe(204);
    expect(deletesOf(secretId)).toStrictEqual(deleted(secretId));
  });

  it("deletes nothing when a User's delete rolls back on a wrong password", async () => {
    const owner = await newUser();
    const { wishId } = await ownWish(owner);
    await setWishPicture(handler, owner, wishId);

    await expect(
      statusOf(
        callAs(handler, owner, "POST", "/me/delete", {
          password: `${TEST_PASSWORD}-wrong`,
        })
      )
    ).resolves.toBe(403);
    expect(deletesOf(wishId)).toStrictEqual([]);
  });

  it("deletes the picture of a Secret Wish after its adder and the Owner stop being Friends", async () => {
    const { adder, owner, secretId } = await secretSetup();
    await setWishPicture(handler, adder, secretId, { secret: true });

    await expect(
      statusOf(callAs(handler, owner, "DELETE", `/friends/${adder.handle}`))
    ).resolves.toBe(204);
    expect(deletesOf(secretId)).toStrictEqual(deleted(secretId));
  });

  it("keeps the picture of another Friend's Secret Wish when a Friendship ends", async () => {
    const { adder, other, owner, secretId } = await secretSetup();
    await setWishPicture(handler, adder, secretId, { secret: true });

    await expect(
      statusOf(callAs(handler, owner, "DELETE", `/friends/${other.handle}`))
    ).resolves.toBe(204);
    expect(deletesOf(secretId)).toStrictEqual([]);
  });
});

describe("Wish pictures when R2 fails to delete", () => {
  const failing = recordedFiles({ failDeletes: true });
  const failingHandler = testApp(undefined, { files: failing.layer });

  it("still deletes the Wish, logging the failure only", async () => {
    const owner = await signUpNext(failingHandler, "failing_wish");
    const wishlist = await createWishlist(failingHandler, owner);
    const wish = await addWish(failingHandler, owner, wishlist.id);
    await setWishPicture(failingHandler, owner, wish.id);

    await expect(
      statusOf(callAs(failingHandler, owner, "DELETE", `/wishes/${wish.id}`))
    ).resolves.toBe(204);
    expect(failing.deleted.map(({ key }) => key)).toContain(
      keyOf(wish.id, PROFILE_PICTURE)
    );
  });
});
