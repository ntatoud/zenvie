import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Notification } from "@zenvie/contracts/notifications/notification";
import { ReservedGroup } from "@zenvie/contracts/wishlists/reserved";

import {
  addWish,
  befriendUsers,
  bodyOf,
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

const contribution = (wishId: string) => `/wishes/${wishId}/contribution`;

const sharing = (wishId: string) => `/wishes/${wishId}/reservation/sharing`;

const reserve = async (user: TestUser, wishId: string, open = false) =>
  await ok(201, user, "POST", `/wishes/${wishId}/reservation`, {
    comment: null,
    openToSharing: open,
  });

const setSharing = async (user: TestUser, wishId: string, open: boolean) =>
  await ask(user, "PUT", sharing(wishId), { openToSharing: open });

const NOTHING = { amount: null, comment: null };

const contribute = async (user: TestUser, wishId: string, body?: ApiBody) =>
  await ask(user, "POST", contribution(wishId), body ?? NOTHING);

const notificationsOf = async (user: TestUser) => {
  const notifications = await bodyOf(
    Schema.Array(Notification),
    callAs(handler, user, "GET", "/notifications")
  );

  return notifications
    .filter(({ kind }) => kind !== "shared-wishlist" && kind !== "new-friend")
    .map(
      ({ id: _id, read: _read, updatedAt: _updatedAt, ...notification }) =>
        notification
    );
};

let alice: TestUser;
let bob: TestUser;
let carol: TestUser;
let dave: TestUser;
let wishlistId = "";

const newWish = async (title: string) => {
  const { id } = await addWish(handler, alice, wishlistId, { title });

  return id;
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

describe("/api/wishes/:id/reservation/sharing", () => {
  beforeAll(setUp);

  it("opens a Reservation to sharing at once, or later, and closes it", async () => {
    const bike = await newWish("A bike");
    const kite = await newWish("A kite");

    const opened = await reserve(bob, bike, true);

    await expect(opened.json()).resolves.toStrictEqual({
      comment: null,
      openToSharing: true,
      purchasePrice: null,
      wishId: bike,
    });

    await reserve(bob, kite);

    const later = await setSharing(bob, kite, true);

    expect(later.status).toBe(200);
    await expect(later.json()).resolves.toStrictEqual({ openToSharing: true });
    await expect(
      reservationSeenBy(handler, carol, alice.handle, kite)
    ).resolves.toMatchObject({ contributions: [], openToSharing: true });

    await ok(200, bob, "PUT", sharing(kite), { openToSharing: false });

    await expect(
      reservationSeenBy(handler, carol, alice.handle, kite)
    ).resolves.toMatchObject({ openToSharing: false });
  });

  it("lets only the User who reserved the Wish open it", async () => {
    const lamp = await newWish("A lamp");

    await expect(
      refusalOf(setSharing(carol, lamp, true))
    ).resolves.toStrictEqual({
      status: 404,
      tag: "ReservationNotFound",
    });

    await reserve(bob, lamp);

    await expect(
      refusalOf(setSharing(carol, lamp, true))
    ).resolves.toStrictEqual({
      status: 404,
      tag: "ReservationNotFound",
    });
    await expect(
      refusalOf(setSharing(alice, lamp, true))
    ).resolves.toStrictEqual({
      status: 404,
      tag: "WishNotFound",
    });
  });
});

describe("/api/wishes/:id/contribution", () => {
  beforeAll(setUp);

  it("adds a Friend's Contribution, which every Friend sees with its amount, comment and author", async () => {
    const bike = await newWish("A bike");

    await reserve(bob, bike, true);

    const added = await contribute(carol, bike, {
      amount: 2500,
      comment: "  Count me in  ",
    });

    expect(added.status).toBe(201);
    await expect(added.json()).resolves.toStrictEqual({
      amount: 2500,
      comment: "Count me in",
      wishId: bike,
    });

    const seen = {
      amount: 2500,
      comment: "Count me in",
      contributor: { displayName: "Carol", id: carol.id },
    };

    await expect(
      reservationSeenBy(handler, dave, alice.handle, bike)
    ).resolves.toMatchObject({
      contributions: [{ ...seen, isMine: false }],
    });
    await expect(
      reservationSeenBy(handler, carol, alice.handle, bike)
    ).resolves.toMatchObject({ contributions: [{ ...seen, isMine: true }] });
  });

  it("adds one without an amount or a comment, and keeps none for a blank comment", async () => {
    const book = await newWish("A book");

    await reserve(bob, book, true);

    const added = await contribute(carol, book, {
      amount: null,
      comment: "   ",
    });

    expect(added.status).toBe(201);
    await expect(added.json()).resolves.toStrictEqual({
      amount: null,
      comment: null,
      wishId: book,
    });
  });

  it.each([
    ["a negative amount", -1],
    ["a fraction of a minor unit", 12.5],
    ["an amount over the largest price", 100_000_000],
  ])("refuses %s with 400", async (_case, amount) => {
    const scarf = await newWish(`A scarf ${String(amount)}`);

    await reserve(bob, scarf, true);

    await expect(
      statusOf(contribute(carol, scarf, { amount, comment: null }))
    ).resolves.toBe(400);
  });

  it("refuses a second Contribution of the same Friend, the reserver's own, the Owner's, and any while sharing is closed", async () => {
    const tent = await newWish("A tent");
    const pan = await newWish("A pan");
    const cup = await newWish("A cup");

    await expect(refusalOf(contribute(carol, cup))).resolves.toStrictEqual({
      status: 409,
      tag: "NotOpenToSharing",
    });

    await reserve(bob, tent, true);
    await reserve(bob, pan);
    await ok(201, carol, "POST", contribution(tent), {
      amount: null,
      comment: null,
    });

    await expect(refusalOf(contribute(carol, tent))).resolves.toStrictEqual({
      status: 409,
      tag: "AlreadyContributing",
    });
    await expect(refusalOf(contribute(bob, tent))).resolves.toStrictEqual({
      status: 403,
      tag: "OwnReservation",
    });
    await expect(refusalOf(contribute(alice, tent))).resolves.toStrictEqual({
      status: 403,
      tag: "OwnWish",
    });
    await expect(refusalOf(contribute(carol, pan))).resolves.toStrictEqual({
      status: 409,
      tag: "NotOpenToSharing",
    });
  });

  it("keeps the Contributions made when sharing closes, which their makers can still change", async () => {
    const drum = await newWish("A drum");

    await reserve(bob, drum, true);
    await ok(201, carol, "POST", contribution(drum), {
      amount: 1000,
      comment: null,
    });
    await ok(200, bob, "PUT", sharing(drum), { openToSharing: false });

    await expect(refusalOf(contribute(dave, drum))).resolves.toStrictEqual({
      status: 409,
      tag: "NotOpenToSharing",
    });

    const changed = await ask(carol, "PUT", contribution(drum), {
      amount: 1500,
      comment: "Half",
    });

    expect(changed.status).toBe(200);
    await expect(changed.json()).resolves.toStrictEqual({
      amount: 1500,
      comment: "Half",
      wishId: drum,
    });
    await expect(
      reservationSeenBy(handler, dave, alice.handle, drum)
    ).resolves.toMatchObject({
      contributions: [{ amount: 1500, comment: "Half" }],
      openToSharing: false,
    });
  });

  it("lets only its maker change or withdraw a Contribution, never the User who reserved", async () => {
    const vase = await newWish("A vase");

    await reserve(bob, vase, true);
    await ok(201, carol, "POST", contribution(vase), {
      amount: null,
      comment: null,
    });

    const refusals = await Promise.all(
      [bob, dave].flatMap((user) => [
        refusalOf(ask(user, "DELETE", contribution(vase))),
        refusalOf(
          ask(user, "PUT", contribution(vase), { amount: 1, comment: null })
        ),
      ])
    );

    expect(refusals).toStrictEqual(
      Array.from({ length: 4 }, () => ({
        status: 404,
        tag: "ContributionNotFound",
      }))
    );

    await ok(204, carol, "DELETE", contribution(vase));

    await expect(
      reservationSeenBy(handler, dave, alice.handle, vase)
    ).resolves.toMatchObject({ contributions: [] });
    await expect(
      refusalOf(ask(carol, "DELETE", contribution(vase)))
    ).resolves.toStrictEqual({ status: 404, tag: "ContributionNotFound" });
  });
});

describe("Contributions, as the Owner sees them", () => {
  beforeAll(setUp);

  it("leaves no trace of sharing or Contributions in what the Owner receives", async () => {
    const bike = await newWish("A bike");

    await reserve(bob, bike, true);
    await ok(201, carol, "POST", contribution(bike), {
      amount: 4200,
      comment: "From Carol",
    });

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
      expect(answer).not.toMatch(/contribut|sharing|4200|From Carol/iu);
    }
  });
});

describe("Contributions, and the Notifications they leave", () => {
  beforeAll(setUp);

  it("tells the User who reserved when a Contribution is added or withdrawn, not when its amount changes", async () => {
    const bike = await newWish("A bike");

    await reserve(bob, bike, true);
    await ok(201, carol, "POST", contribution(bike), {
      amount: 100,
      comment: null,
    });

    await expect(notificationsOf(bob)).resolves.toStrictEqual([
      {
        contributorName: "Carol",
        kind: "contribution-added",
        ownerName: "Alice",
        wishTitle: "A bike",
      },
    ]);

    await ok(204, bob, "DELETE", "/notifications/read");
    await ok(204, bob, "POST", "/notifications/read-all");
    await ok(204, bob, "DELETE", "/notifications/read");
    await ok(200, carol, "PUT", contribution(bike), {
      amount: 200,
      comment: null,
    });

    await expect(notificationsOf(bob)).resolves.toStrictEqual([]);

    await ok(204, carol, "DELETE", contribution(bike));

    await expect(notificationsOf(bob)).resolves.toStrictEqual([
      {
        contributorName: "Carol",
        kind: "contribution-withdrawn",
        ownerName: "Alice",
        wishTitle: "A bike",
      },
    ]);
  });

  it("tells each contributing Friend when the Owner changes, archives or deletes the Wish", async () => {
    const kite = await newWish("A kite");
    const ball = await newWish("A ball");

    await reserve(bob, kite, true);
    await reserve(bob, ball, true);
    await ok(201, dave, "POST", contribution(kite), {
      amount: null,
      comment: null,
    });
    await ok(201, dave, "POST", contribution(ball), {
      amount: null,
      comment: null,
    });
    await ok(200, alice, "PUT", `/wishes/${kite}`, {
      note: null,
      price: null,
      title: "A red kite",
      url: null,
    });
    await ok(200, alice, "POST", `/wishes/${ball}/archive`, {
      reason: "Received",
    });

    const told = await notificationsOf(dave);

    expect(told).toContainEqual({
      contributed: true,
      kind: "wish-changed",
      ownerName: "Alice",
      wishTitle: "A red kite",
    });
    expect(told).toContainEqual({
      contributed: true,
      kind: "wish-archived",
      ownerName: "Alice",
      reason: "Received",
      wishTitle: "A ball",
    });

    await ok(204, alice, "DELETE", `/wishes/${kite}`);

    await expect(notificationsOf(dave)).resolves.toContainEqual({
      contributed: true,
      kind: "wish-deleted",
      ownerName: "Alice",
      wishTitle: "A red kite",
    });
  });

  it("cancels the Contributions with their Reservation, and tells each contributing Friend", async () => {
    const lamp = await newWish("A lamp");

    await reserve(bob, lamp, true);
    await ok(201, carol, "POST", contribution(lamp), {
      amount: 500,
      comment: null,
    });
    await ok(201, dave, "POST", contribution(lamp), {
      amount: null,
      comment: null,
    });
    await ok(204, bob, "DELETE", `/wishes/${lamp}/reservation`);

    const told = await Promise.all([carol, dave].map(notificationsOf));

    expect(
      told.map((notifications) =>
        notifications.filter(({ kind }) => kind === "contribution-cancelled")
      )
    ).toStrictEqual(
      Array.from({ length: 2 }, () => [
        {
          kind: "contribution-cancelled",
          ownerName: "Alice",
          reserverName: "Bob",
          wishTitle: "A lamp",
        },
      ])
    );

    await reserve(bob, lamp, true);

    await expect(
      reservationSeenBy(handler, carol, alice.handle, lamp)
    ).resolves.toMatchObject({ contributions: [] });
  });
});

describe("/api/reservations, for a contributing Friend", () => {
  beforeAll(setUp);

  it("lists the Wishes a Friend contributes to, archived ones with the reason, and refuses to withdraw from an archived one", async () => {
    const tent = await newWish("A tent");

    await reserve(bob, tent, true);
    await ok(201, carol, "POST", contribution(tent), {
      amount: 3000,
      comment: "My share",
    });
    await ok(200, alice, "POST", `/wishes/${tent}/archive`, {
      reason: "AlreadyHave",
    });

    const listed = await bodyOf(
      Schema.Array(ReservedGroup),
      ask(carol, "GET", "/reservations")
    );

    expect(listed).toMatchObject([
      {
        owner: { id: alice.id },
        reservations: [
          {
            comment: "My share",
            contribution: {
              amount: 3000,
              reserver: { displayName: "Bob", id: bob.id },
            },
            state: { _tag: "Archived", reason: "AlreadyHave" },
            title: "A tent",
            wishId: tent,
          },
        ],
      },
    ]);
    await expect(
      refusalOf(ask(carol, "DELETE", contribution(tent)))
    ).resolves.toStrictEqual({ status: 409, tag: "WishArchived" });
  });
});
