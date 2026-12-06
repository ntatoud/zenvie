import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { ReservedGroup } from "@zenvie/contracts/wishlists/reserved";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest as request,
  befriendUsers,
  reservationSeenBy,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeReserved = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(ReservedGroup))
);

const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));

const decodeWish = Schema.decodeUnknownSync(Schema.toCodecJson(OwnedWish));

const decodeTagged = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

/** A Wish id no Wish has. */
const UNKNOWN_WISH = "0190a4c4-0000-7000-8000-000000000000";

/** The status and error tag of an answer. */
const refusal = async (response: Response) => {
  const { _tag: tag } = decodeTagged(await response.json());

  return { status: response.status, tag };
};

const wish = (title: string, fields: Partial<ApiBody> = {}) => ({
  imageUrl: null,
  note: null,
  price: null,
  title,
  url: null,
  ...fields,
});

const handler = testApp();

const signUp = async (displayName: string) =>
  await signUpUser(handler, displayName.toLowerCase(), displayName);

const createWishlist = async (owner: TestUser, name: string) => {
  const created = await handler(
    request("POST", "/wishlists", owner.cookie, { currency: "EUR", name })
  );

  expect(created.status).toBe(201);

  return decodeWishlist(await created.json()).id;
};

const addWish = async (
  owner: TestUser,
  wishlistId: string,
  title: string,
  fields: Partial<ApiBody> = {}
) => {
  const response = await handler(
    request(
      "POST",
      `/wishlists/${wishlistId}/wishes`,
      owner.cookie,
      wish(title, fields)
    )
  );

  expect(response.status).toBe(201);

  return decodeWish(await response.json()).id;
};

/** Sends the Owner's write, which must succeed. */
const write = async (
  owner: TestUser,
  method: string,
  path: string,
  body?: ApiBody
) => {
  const response = await handler(request(method, path, owner.cookie, body));

  expect(response.ok).toBeTruthy();
};

const reserve = async (
  user: TestUser,
  wishId: string,
  comment: string | null
) => {
  const response = await handler(
    request("POST", `/wishes/${wishId}/reservation`, user.cookie, {
      comment,
    })
  );

  expect(response.status).toBe(201);
};

const reservedOf = async (user: TestUser) => {
  const response = await handler(request("GET", "/reservations", user.cookie));

  expect(response.status).toBe(200);

  return decodeReserved(await response.json());
};

/** The caller's Reservation of `wishId` in Reserved, if any. */
const entry = async (user: TestUser, wishId: string) => {
  const groups = await reservedOf(user);

  return groups
    .flatMap(({ reservations }) => reservations)
    .find((reservation) => reservation.wishId === wishId);
};

const dismiss = async (user: TestUser, wishId: string) =>
  await handler(request("DELETE", `/reservations/${wishId}`, user.cookie));

let alice: TestUser;
let bob: TestUser;
let carol: TestUser;
let wishlistId = "";

const setUp = async () => {
  alice = await signUp("Alice");
  bob = await signUp("Bob");
  carol = await signUp("Carol");
  await befriendUsers(handler, alice, bob);
  await befriendUsers(handler, alice, carol);
  wishlistId = await createWishlist(alice, "Birthday");
};

describe("/api/reservations", () => {
  beforeAll(setUp);

  it("answers an empty list to a TestUser who reserved nothing", async () => {
    const nobody = await signUp("Nobody");

    await expect(reservedOf(nobody)).resolves.toStrictEqual([]);
  });

  it("groups my Reservations by Owner, by name, each with its Wish and comment", async () => {
    const erin = await signUp("Erin");
    const gus = await signUp("Gus");
    const hana = await signUp("Hana");
    await befriendUsers(handler, gus, erin);
    await befriendUsers(handler, hana, erin);

    const gusList = await createWishlist(gus, "Gus's list");
    const hanaList = await createWishlist(hana, "Hana's list");

    const kite = await addWish(hana, hanaList, "A kite", {
      note: "Red",
      price: 1999,
      url: "https://example.com/kite",
    });

    const book = await addWish(gus, gusList, "A book");
    const pen = await addWish(gus, gusList, "A pen");
    await reserve(erin, kite, "With Sam");
    await reserve(erin, book, null);
    await reserve(erin, pen, null);

    const groups = await reservedOf(erin);

    expect(groups.map(({ owner }) => owner)).toStrictEqual([
      { displayName: "Gus", handle: "gus", id: gus.id },
      { displayName: "Hana", handle: "hana", id: hana.id },
    ]);
    // Newest first within a group.
    expect(groups[0]?.reservations.map(({ wishId }) => wishId)).toStrictEqual([
      pen,
      book,
    ]);
    expect(groups[1]?.reservations).toMatchObject([
      {
        comment: "With Sam",
        currency: "EUR",
        note: "Red",
        price: 1999,
        state: { _tag: "Active" },
        title: "A kite",
        updatedSinceReserved: false,
        url: "https://example.com/kite",
        wishId: kite,
        wishlistName: "Hana's list",
      },
    ]);
    expect(
      groups[0]?.reservations.map(({ wishlistName }) => wishlistName)
    ).toStrictEqual(["Gus's list", "Gus's list"]);
  });
});

describe("/api/reservations, whose Reservations show", () => {
  it("shows nobody else's Reservations", async () => {
    const lamp = await addWish(alice, wishlistId, "A lamp");
    await reserve(bob, lamp, "Secret");

    await expect(entry(carol, lamp)).resolves.toBeUndefined();
    await expect(entry(alice, lamp)).resolves.toBeUndefined();
    await expect(entry(bob, lamp)).resolves.toMatchObject({
      comment: "Secret",
    });
  });

  it("flags a Wish whose content the Owner changed after my Reservation, in Reserved and on the Wishlist", async () => {
    const bike = await addWish(alice, wishlistId, "A bike");
    await reserve(bob, bike, null);

    // Writing the same content changes nothing; neither do archive and restore.
    await write(alice, "PUT", `/wishes/${bike}`, wish("A bike"));
    await write(alice, "POST", `/wishes/${bike}/archive`, {
      reason: "Received",
    });
    await write(alice, "DELETE", `/wishes/${bike}/archive`);

    await expect(entry(bob, bike)).resolves.toMatchObject({
      updatedSinceReserved: false,
    });
    await expect(
      reservationSeenBy(handler, bob, alice.handle, bike)
    ).resolves.toMatchObject({
      updatedSinceReserved: false,
    });

    await write(alice, "PUT", `/wishes/${bike}`, wish("A red bike"));

    await expect(entry(bob, bike)).resolves.toMatchObject({
      title: "A red bike",
      updatedSinceReserved: true,
    });
    await expect(
      reservationSeenBy(handler, bob, alice.handle, bike)
    ).resolves.toMatchObject({
      isMine: true,
      updatedSinceReserved: true,
    });
    // Another Friend's view of my Reservation never carries the flag.
    await expect(
      reservationSeenBy(handler, carol, alice.handle, bike)
    ).resolves.toMatchObject({
      isMine: false,
      updatedSinceReserved: false,
    });
  });
});

describe("/api/reservations, an archived Wish", () => {
  it("shows an archived Wish with its reason, and active again once restored", async () => {
    const tent = await addWish(alice, wishlistId, "A tent");
    await reserve(bob, tent, null);
    await write(alice, "POST", `/wishes/${tent}/archive`, {
      reason: "AlreadyHave",
    });

    await expect(entry(bob, tent)).resolves.toMatchObject({
      state: { _tag: "Archived", reason: "AlreadyHave" },
      wishlistName: "Birthday",
    });

    await write(alice, "DELETE", `/wishes/${tent}/archive`);

    await expect(entry(bob, tent)).resolves.toMatchObject({
      state: { _tag: "Active" },
    });
    await expect(
      reservationSeenBy(handler, carol, alice.handle, tent)
    ).resolves.toMatchObject({
      reserver: { displayName: "Bob", id: bob.id },
    });

    const cancelled = await handler(
      request("DELETE", `/wishes/${tent}/reservation`, bob.cookie)
    );

    expect(cancelled.status).toBe(204);
    await expect(entry(bob, tent)).resolves.toBeUndefined();
  });

  it("orders a group active first, then archived, then deleted", async () => {
    const ivy = await signUp("Ivy");
    const jon = await signUp("Jon");
    await befriendUsers(handler, jon, ivy);

    const list = await createWishlist(jon, "Jon's list");
    const gone = await addWish(jon, list, "Gone");
    const kept = await addWish(jon, list, "Kept");
    const live = await addWish(jon, list, "Live");

    // One after the other: the newest Reservation comes first in its state.
    await reserve(ivy, gone, null);
    await reserve(ivy, kept, null);
    await reserve(ivy, live, null);

    await write(jon, "POST", `/wishes/${kept}/archive`, {
      reason: "Received",
    });
    await write(jon, "DELETE", `/wishes/${gone}`);

    const [group] = await reservedOf(ivy);

    expect(
      group?.reservations.map(({ state, wishId }) => [wishId, state._tag])
    ).toStrictEqual([
      [live, "Active"],
      [kept, "Archived"],
      [gone, "WishDeleted"],
    ]);
  });
});

describe("/api/reservations, dismissing", () => {
  it("refuses to dismiss a live Reservation, archived or not, or one that is not mine", async () => {
    const cup = await addWish(alice, wishlistId, "A cup");
    const mug = await addWish(alice, wishlistId, "A mug");
    await reserve(bob, cup, null);
    await reserve(bob, mug, null);
    await write(alice, "POST", `/wishes/${mug}/archive`, {
      reason: "NoLongerWanted",
    });

    const stillLive = { status: 409, tag: "ReservationStillLive" };
    const notFound = { status: 404, tag: "ReservationNotFound" };

    await expect(refusal(await dismiss(bob, cup))).resolves.toStrictEqual(
      stillLive
    );
    await expect(refusal(await dismiss(bob, mug))).resolves.toStrictEqual(
      stillLive
    );

    await write(alice, "DELETE", `/wishes/${cup}`);

    await expect(refusal(await dismiss(carol, cup))).resolves.toStrictEqual(
      notFound
    );
    await expect(
      refusal(await dismiss(bob, UNKNOWN_WISH))
    ).resolves.toStrictEqual(notFound);
  });
});

describe("/api/reservations, a deleted Wish or Wishlist", () => {
  it("keeps a deleted Wish with its comment until I dismiss it", async () => {
    const vase = await addWish(alice, wishlistId, "A vase");
    await reserve(bob, vase, "Blue");
    await write(alice, "DELETE", `/wishes/${vase}`);

    await expect(entry(bob, vase)).resolves.toMatchObject({
      comment: "Blue",
      state: { _tag: "WishDeleted" },
      title: "A vase",
      wishlistName: "Birthday",
    });

    const dismissed = await dismiss(bob, vase);

    expect(dismissed.status).toBe(204);
    await expect(entry(bob, vase)).resolves.toBeUndefined();
    await expect(refusal(await dismiss(bob, vase))).resolves.toStrictEqual({
      status: 404,
      tag: "ReservationNotFound",
    });
  });

  it("keeps every Reservation of a deleted Wishlist, with its name, until dismissed", async () => {
    const kim = await signUp("Kim");
    const lou = await signUp("Lou");
    await befriendUsers(handler, lou, kim);

    const list = await createWishlist(lou, "Christmas");
    const scarf = await addWish(lou, list, "A scarf");
    await reserve(kim, scarf, null);
    await write(lou, "DELETE", `/wishlists/${list}`);

    await expect(entry(kim, scarf)).resolves.toMatchObject({
      state: { _tag: "WishlistDeleted" },
      title: "A scarf",
      wishlistName: "Christmas",
    });

    const dismissed = await dismiss(kim, scarf);

    expect(dismissed.status).toBe(204);
    await expect(reservedOf(kim)).resolves.toStrictEqual([]);
  });
});

describe("/api/reservations, without a Session", () => {
  it("answers 401 without a Session", async () => {
    const listed = await handler(request("GET", "/reservations"));

    const dismissed = await handler(
      request("DELETE", `/reservations/${UNKNOWN_WISH}`)
    );

    expect(listed.status).toBe(401);
    expect(dismissed.status).toBe(401);
  });
});
