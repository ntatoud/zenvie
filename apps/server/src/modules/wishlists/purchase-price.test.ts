import { beforeAll, describe, expect, it } from "vite-plus/test";

import {
  addWish,
  befriendUsers,
  callAs,
  createWishlist,
  refusalOf,
  reservationSeenBy,
  signUpUser,
  statusOf,
  testApp,
  withFlagsOn,
} from "#/test/harness.ts";
import type { ApiBody, TestUser } from "#/test/harness.ts";

const handler = testApp(withFlagsOn(["contributions"]));

let round = 0;

const signUp = async (displayName: string) =>
  await signUpUser(
    handler,
    `${displayName.toLowerCase()}${String(round)}`,
    displayName
  );

const ask = async (
  user: TestUser,
  method: string,
  path: string,
  body?: ApiBody
) => await callAs(handler, user, method, path, body);

const ok = async (
  status: number,
  user: TestUser,
  method: string,
  path: string,
  body?: ApiBody
) => {
  const response = await ask(user, method, path, body);

  expect(response.status, `${method} ${path}`).toBe(status);

  return response;
};

const purchasePrice = (wishId: string) =>
  `/wishes/${wishId}/reservation/purchase-price`;

const contribution = (wishId: string) => `/wishes/${wishId}/contribution`;

const setPrice = async (user: TestUser, wishId: string, price: number | null) =>
  await ask(user, "PUT", purchasePrice(wishId), { purchasePrice: price });

const reserveAt = async (user: TestUser, wishId: string, priced?: ApiBody) =>
  await ask(user, "POST", `/wishes/${wishId}/reservation`, {
    comment: null,
    openToSharing: true,
    ...priced,
  });

const reserve = async (user: TestUser, wishId: string) => {
  const response = await reserveAt(user, wishId);

  expect(response.status, `reserve ${wishId}`).toBe(201);

  return response;
};

const give = async (user: TestUser, wishId: string, amount: number | null) =>
  await ask(user, "POST", contribution(wishId), { amount, comment: null });

const change = async (
  user: TestUser,
  wishId: string,
  amount: number | null,
  comment: string | null = null
) => await ask(user, "PUT", contribution(wishId), { amount, comment });

let alice: TestUser;
let bob: TestUser;
let carol: TestUser;
let dave: TestUser;
let wishlistId = "";

const newWish = async (title: string, price: number | null = null) => {
  const { id } = await addWish(handler, alice, wishlistId, { price, title });

  return id;
};

const priceSeenBy = async (viewer: TestUser, wishId: string) => {
  const reservation = await reservationSeenBy(
    handler,
    viewer,
    alice.handle,
    wishId
  );

  return reservation?.purchasePrice;
};

const setUp = async () => {
  round += 1;
  alice = await signUp("Alice");
  bob = await signUp("Bob");
  carol = await signUp("Carol");
  dave = await signUp("Dave");
  await befriendUsers(handler, alice, bob);
  await befriendUsers(handler, alice, carol);
  await befriendUsers(handler, alice, dave);

  ({ id: wishlistId } = await createWishlist(handler, alice));
};

const ABOVE = { status: 409, tag: "AbovePurchasePrice" };

const INVALID_PRICES = [
  ["a negative price", -1],
  ["a fraction of a minor unit", 12.5],
  ["a price over the largest price", 100_000_000],
] as const;

describe("/api/wishes/:id/reservation/purchase-price", () => {
  beforeAll(setUp);

  it("lets the User who reserved set, change and clear it, which every Friend sees", async () => {
    const bike = await newWish("A bike");

    await reserve(bob, bike);

    const set = await setPrice(bob, bike, 12_000);

    expect(set.status).toBe(200);
    await expect(set.json()).resolves.toStrictEqual({ purchasePrice: 12_000 });
    await expect(
      Promise.all([priceSeenBy(carol, bike), priceSeenBy(bob, bike)])
    ).resolves.toStrictEqual([12_000, 12_000]);

    await ok(200, bob, "PUT", purchasePrice(bike), { purchasePrice: 9000 });
    await expect(priceSeenBy(dave, bike)).resolves.toBe(9000);

    await ok(200, bob, "PUT", purchasePrice(bike), { purchasePrice: null });
    await expect(priceSeenBy(dave, bike)).resolves.toBeNull();
  });

  it("never stands in the Wish's price for a missing Purchase price", async () => {
    const lamp = await newWish("A lamp", 5000);

    await reserve(bob, lamp);

    await expect(priceSeenBy(carol, lamp)).resolves.toBeNull();
  });

  it("lets no one else set it: another Friend, the Owner, or anyone before a Reservation", async () => {
    const kite = await newWish("A kite");

    await expect(refusalOf(setPrice(carol, kite, 100))).resolves.toStrictEqual({
      status: 404,
      tag: "ReservationNotFound",
    });

    await reserve(bob, kite);

    await expect(refusalOf(setPrice(carol, kite, 100))).resolves.toStrictEqual({
      status: 404,
      tag: "ReservationNotFound",
    });
    await expect(refusalOf(setPrice(alice, kite, 100))).resolves.toStrictEqual({
      status: 404,
      tag: "WishNotFound",
    });
    await expect(priceSeenBy(carol, kite)).resolves.toBeNull();
  });

  it.each(INVALID_PRICES)("refuses %s with 400", async (_case, price) => {
    const scarf = await newWish(`A scarf ${String(price)}`);

    await reserve(bob, scarf);

    await expect(statusOf(setPrice(bob, scarf, price))).resolves.toBe(400);
  });

  it("refuses a change once the Wish is archived", async () => {
    const drum = await newWish("A drum");

    await reserve(bob, drum);
    await ok(200, alice, "POST", `/wishes/${drum}/archive`, {
      reason: "Received",
    });

    await expect(refusalOf(setPrice(bob, drum, 100))).resolves.toStrictEqual({
      status: 409,
      tag: "WishArchived",
    });
  });
});

describe("/api/wishes/:id/reservation, with a Purchase price", () => {
  beforeAll(setUp);

  it("stores it with the Reservation, which every Friend then sees with what is left to cover", async () => {
    const bike = await newWish("A bike", 20_000);

    const reserved = await reserveAt(bob, bike, { purchasePrice: 12_000 });

    expect(reserved.status).toBe(201);
    await expect(reserved.json()).resolves.toMatchObject({
      openToSharing: true,
      purchasePrice: 12_000,
    });
    await ok(201, carol, "POST", contribution(bike), {
      amount: 5000,
      comment: null,
    });

    await expect(
      reservationSeenBy(handler, dave, alice.handle, bike)
    ).resolves.toMatchObject({
      contributions: [expect.objectContaining({ amount: 5000 })],
      purchasePrice: 12_000,
    });
    await expect(refusalOf(give(dave, bike, 7001))).resolves.toStrictEqual(
      ABOVE
    );
  });

  it.each([
    ["no Purchase price", {}],
    ["a blank Purchase price", { purchasePrice: null }],
  ])("stores none from %s, never the Wish's price", async (name, priced) => {
    const lamp = await newWish(`A lamp from ${name}`, 5000);

    const reserved = await reserveAt(bob, lamp, priced);

    await expect(reserved.json()).resolves.toMatchObject({
      purchasePrice: null,
    });
    await expect(priceSeenBy(carol, lamp)).resolves.toBeNull();
  });

  it.each(INVALID_PRICES)(
    "refuses %s with 400, and reserves nothing",
    async (_case, price) => {
      const scarf = await newWish(`A reserved scarf ${String(price)}`);

      await expect(
        statusOf(reserveAt(bob, scarf, { purchasePrice: price }))
      ).resolves.toBe(400);
      await expect(
        reservationSeenBy(handler, carol, alice.handle, scarf)
      ).resolves.toBeNull();
    }
  );
});

describe("Contributions, under a Purchase price", () => {
  beforeAll(setUp);

  it("refuses a new Contribution that takes the amounts above it, and takes one that reaches it", async () => {
    const tent = await newWish("A tent");

    await reserve(bob, tent);
    await setPrice(bob, tent, 10_000);
    await ok(201, carol, "POST", contribution(tent), {
      amount: 6000,
      comment: null,
    });

    await expect(refusalOf(give(dave, tent, 4001))).resolves.toStrictEqual(
      ABOVE
    );
    await expect(statusOf(give(dave, tent, 4000))).resolves.toBe(201);
  });

  it("takes a Contribution without an amount even once the amounts reach it", async () => {
    const pan = await newWish("A pan");

    await reserve(bob, pan);
    await setPrice(bob, pan, 3000);
    await give(carol, pan, 3000);

    await expect(statusOf(give(dave, pan, null))).resolves.toBe(201);
  });

  it("refuses a raise above it, and takes a lower amount or a new comment", async () => {
    const cup = await newWish("A cup");

    await reserve(bob, cup);
    await setPrice(bob, cup, 5000);
    await give(carol, cup, 2000);
    await give(dave, cup, 2000);

    await expect(refusalOf(change(carol, cup, 3001))).resolves.toStrictEqual(
      ABOVE
    );
    await expect(statusOf(change(dave, cup, 1000, "Half"))).resolves.toBe(200);
    await expect(statusOf(change(carol, cup, 4000))).resolves.toBe(200);
    await expect(statusOf(change(carol, cup, 4000, "Kept"))).resolves.toBe(200);
  });

  it("refuses a first amount on a Contribution that had none, above it", async () => {
    const mug = await newWish("A mug");

    await reserve(bob, mug);
    await setPrice(bob, mug, 1000);
    await give(carol, mug, null);
    await give(dave, mug, 1000);

    await expect(refusalOf(change(carol, mug, 1))).resolves.toStrictEqual(
      ABOVE
    );
  });

  it("takes a Purchase price below the amounts given, and lets each keep or lower theirs", async () => {
    const vase = await newWish("A vase");

    await reserve(bob, vase);
    await setPrice(bob, vase, 8000);
    await give(carol, vase, 5000);
    await give(dave, vase, 3000);

    const lowered = await setPrice(bob, vase, 6000);

    expect(lowered.status).toBe(200);
    await expect(priceSeenBy(carol, vase)).resolves.toBe(6000);
    await expect(
      statusOf(change(carol, vase, 5000, "Same amount"))
    ).resolves.toBe(200);
    await expect(statusOf(change(dave, vase, 2000))).resolves.toBe(200);
    await expect(refusalOf(change(dave, vase, 2500))).resolves.toStrictEqual(
      ABOVE
    );
  });

  it("lets any amount in once it is cleared", async () => {
    const ball = await newWish("A ball");

    await reserve(bob, ball);
    await setPrice(bob, ball, 1000);
    await setPrice(bob, ball, null);

    await expect(statusOf(give(carol, ball, 50_000))).resolves.toBe(201);
  });
});

describe("A Purchase price, as the Owner sees it", () => {
  beforeAll(setUp);

  it("leaves no trace of it in what the Owner receives", async () => {
    const bike = await newWish("A bike");
    const kite = await newWish("A kite");

    await reserve(bob, bike);
    await setPrice(bob, bike, 76_543);
    await reserveAt(carol, kite, { purchasePrice: 76_543 });

    const answers = await Promise.all(
      [
        "/wishlists",
        `/wishlists/${wishlistId}/wishes`,
        `/wishlists/${wishlistId}/history`,
        "/reservations",
        "/notifications",
      ].map(async (path) => {
        const response = await ask(alice, "GET", path);

        return await response.text();
      })
    );

    for (const answer of answers) {
      expect(answer).not.toMatch(/purchase|76543/iu);
    }
  });
});
