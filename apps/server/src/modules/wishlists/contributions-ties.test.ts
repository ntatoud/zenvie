import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { DataExport } from "@zenvie/contracts/auth/data-export";
import { FriendRemoval } from "@zenvie/contracts/friends/friend";
import { Notification } from "@zenvie/contracts/notifications/notification";
import { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";

import {
  addWish,
  befriendUsers,
  bodyOf,
  callAs,
  createWishlist,
  refusalOf,
  reservationSeenBy,
  signUpUser,
  TEST_PASSWORD,
  testApp,
  withFlagsOn,
} from "#/test/harness.ts";
import type { ApiBody, TestUser } from "#/test/harness.ts";

const handler = testApp(withFlagsOn(["contributions"]));

const NOTHING = { amount: null, comment: null };

const ok = async (
  status: number,
  user: TestUser,
  method: string,
  path: string,
  body?: ApiBody
) => {
  const response = await callAs(handler, user, method, path, body);

  expect(response.status, `${method} ${path}`).toBe(status);

  return response;
};

let round = 0;

const bobSharesAliceWishWithCarol = async () => {
  round += 1;

  const signUp = async (name: string) =>
    await signUpUser(handler, `${name.toLowerCase()}${String(round)}`, name);

  const [alice, bob, carol, dave] = await Promise.all([
    signUp("Alice"),
    signUp("Bob"),
    signUp("Carol"),
    signUp("Dave"),
  ]);

  await befriendUsers(handler, alice, bob);
  await befriendUsers(handler, alice, carol);
  await befriendUsers(handler, alice, dave);

  const wishlist = await createWishlist(handler, alice);
  const wish = await addWish(handler, alice, wishlist.id, { title: "A bike" });

  await ok(201, bob, "POST", `/wishes/${wish.id}/reservation`, {
    comment: null,
    openToSharing: true,
  });
  await ok(201, carol, "POST", `/wishes/${wish.id}/contribution`, {
    amount: 2500,
    comment: "Half",
  });

  return { alice, bob, carol, dave, wishId: wish.id, wishlistId: wishlist.id };
};

const notificationsOf = async (user: TestUser) => {
  const notifications = await bodyOf(
    Schema.Array(Notification),
    callAs(handler, user, "GET", "/notifications")
  );

  return notifications.map(
    ({ id: _id, read: _read, updatedAt: _updatedAt, ...notification }) =>
      notification
  );
};

const deleteUser = async (user: TestUser) =>
  await ok(204, user, "POST", "/me/delete", { password: TEST_PASSWORD });

describe("Contributions, once a Friendship ends", () => {
  it("counts the caller's Contributions on the Friend's Wishes before they end", async () => {
    const { alice, carol } = await bobSharesAliceWishWithCarol();

    await expect(
      bodyOf(
        FriendRemoval,
        callAs(handler, carol, "GET", `/friends/${alice.handle}/removal`)
      )
    ).resolves.toStrictEqual({ contributions: 1, reservations: 0 });
  });

  it("cancels the Contributions a Friend made on the other's Wishlists, and tells them", async () => {
    const { alice, bob, carol, wishId } = await bobSharesAliceWishWithCarol();

    await ok(204, alice, "DELETE", `/friends/${carol.handle}`);

    await expect(
      reservationSeenBy(handler, bob, alice.handle, wishId)
    ).resolves.toMatchObject({ contributions: [] });
    await expect(notificationsOf(carol)).resolves.toContainEqual({
      contributed: true,
      friendName: "Alice",
      kind: "reservations-cancelled",
    });
  });

  it("cancels the Contributions to a Reservation that ends with it, and tells each contributing Friend", async () => {
    const { alice, bob, carol, dave, wishId } =
      await bobSharesAliceWishWithCarol();

    await ok(204, bob, "DELETE", `/friends/${alice.handle}`);

    await expect(
      reservationSeenBy(handler, dave, alice.handle, wishId)
    ).resolves.toBeNull();
    await expect(notificationsOf(carol)).resolves.toContainEqual({
      kind: "contribution-cancelled",
      ownerName: "Alice",
      reserverName: "Bob",
      wishTitle: "A bike",
    });
  });
});

describe("Contributions, once a User deletes themselves", () => {
  it("cancels the Contributions to the Reservations of a User who deletes themselves, and tells each contributing Friend", async () => {
    const { alice, bob, carol, dave, wishId } =
      await bobSharesAliceWishWithCarol();

    await deleteUser(bob);

    await expect(
      reservationSeenBy(handler, dave, alice.handle, wishId)
    ).resolves.toBeNull();
    await expect(notificationsOf(carol)).resolves.toContainEqual({
      kind: "contribution-cancelled",
      ownerName: "Alice",
      reserverName: "Bob",
      wishTitle: "A bike",
    });
  });

  it("tells each contributing Friend when the Owner leaves", async () => {
    const { alice, carol } = await bobSharesAliceWishWithCarol();

    await deleteUser(alice);

    await expect(notificationsOf(carol)).resolves.toContainEqual({
      contributed: true,
      friendName: "Alice",
      kind: "friend-left",
    });
  });

  it("tells each contributing Friend when the Owner deletes the Wishlist", async () => {
    const { alice, carol, wishlistId } = await bobSharesAliceWishWithCarol();

    await ok(204, alice, "DELETE", `/wishlists/${wishlistId}`);

    await expect(notificationsOf(carol)).resolves.toContainEqual({
      contributed: true,
      kind: "wishlist-deleted",
      ownerName: "Alice",
      wishlistName: "Birthday",
    });
  });
});

type Ending = (
  users: Awaited<ReturnType<typeof bobSharesAliceWishWithCarol>>
) => Promise<void>;

const ENDINGS: readonly (readonly [string, Ending])[] = [
  [
    "a cancel",
    async ({ bob, wishId }) => {
      await ok(204, bob, "DELETE", `/wishes/${wishId}/reservation`);
    },
  ],
  [
    "a dismiss of a deleted Wish",
    async ({ alice, bob, wishId }) => {
      await ok(204, alice, "DELETE", `/wishes/${wishId}`);
      await ok(204, bob, "DELETE", `/reservations/${wishId}`);
    },
  ],
  [
    "the end of the reserver's Friendship with the Owner",
    async ({ alice, bob }) => {
      await ok(204, bob, "DELETE", `/friends/${alice.handle}`);
    },
  ],
  [
    "the reserver's delete",
    async ({ bob }) => {
      await deleteUser(bob);
    },
  ],
];

describe("Contributions, on every path that ends their Reservation", () => {
  it.each(ENDINGS)(
    "cancels them on %s, and tells each contributing Friend",
    async (_path, end) => {
      const users = await bobSharesAliceWishWithCarol();

      await end(users);

      await expect(notificationsOf(users.carol)).resolves.toContainEqual({
        kind: "contribution-cancelled",
        ownerName: "Alice",
        reserverName: "Bob",
        wishTitle: "A bike",
      });
    }
  );

  it("cancels them when a Friend deletes the Secret Wish they reserved, and tells each contributing Friend", async () => {
    const { alice, bob, carol, wishlistId } =
      await bobSharesAliceWishWithCarol();

    const { id } = await bodyOf(
      FriendSecretWish,
      callAs(
        handler,
        bob,
        "POST",
        `/friends/${alice.handle}/wishlists/${wishlistId}/secret-wishes`,
        { note: null, price: null, reserve: true, title: "A lamp", url: null }
      ),
      201
    );

    await ok(200, bob, "PUT", `/wishes/${id}/reservation/sharing`, {
      openToSharing: true,
    });
    await ok(201, carol, "POST", `/wishes/${id}/contribution`, NOTHING);
    await ok(204, bob, "DELETE", `/secret-wishes/${id}`);

    await expect(notificationsOf(carol)).resolves.toContainEqual({
      kind: "contribution-cancelled",
      ownerName: "Alice",
      reserverName: "Bob",
      wishTitle: "A lamp",
    });
  });
});

describe("a Contribution on the contributor's Reserved page", () => {
  it("shows the Contribution's own comment, never the reserver's", async () => {
    const { alice, bob, dave, wishlistId } =
      await bobSharesAliceWishWithCarol();

    const { id } = await addWish(handler, alice, wishlistId, {
      title: "A kite",
    });

    await ok(201, bob, "POST", `/wishes/${id}/reservation`, {
      comment: "From Bob",
      openToSharing: true,
    });
    await ok(201, dave, "POST", `/wishes/${id}/contribution`, NOTHING);

    const reserved = await callAs(handler, dave, "GET", "/reservations");

    await expect(reserved.json()).resolves.toMatchObject([
      { reservations: [{ comment: null, title: "A kite" }] },
    ]);
  });
});

const exportOf = async (user: TestUser) =>
  await bodyOf(
    DataExport,
    callAs(handler, user, "POST", "/me/export", { password: TEST_PASSWORD })
  );

describe("Contributions in a Data export", () => {
  it("holds the Contributions the User made, and those to their Reservations with its Purchase price, never any on their own Wishlists", async () => {
    const { alice, bob, carol, wishId } = await bobSharesAliceWishWithCarol();

    await ok(200, bob, "PUT", `/wishes/${wishId}/reservation/purchase-price`, {
      purchasePrice: 7654,
    });

    const [mine, reserved, owned] = await Promise.all([
      exportOf(carol),
      exportOf(bob),
      exportOf(alice),
    ]);

    expect(
      mine.contributions.map(({ contributedAt: _, ...rest }) => rest)
    ).toStrictEqual([
      {
        amount: 2500,
        archived: false,
        comment: "Half",
        currency: "EUR",
        deleted: false,
        ownerHandle: alice.handle,
        reserverHandle: bob.handle,
        wishTitle: "A bike",
      },
    ]);
    expect(
      reserved.reservations.map(
        ({ contributions, openToSharing, purchasePrice }) => ({
          contributions: contributions.map(
            ({ contributedAt: _, ...rest }) => rest
          ),
          openToSharing,
          purchasePrice,
        })
      )
    ).toStrictEqual([
      {
        contributions: [
          { amount: 2500, comment: "Half", contributorHandle: carol.handle },
        ],
        openToSharing: true,
        purchasePrice: 7654,
      },
    ]);
    expect(reserved.contributions).toStrictEqual([]);
    expect(JSON.stringify(owned)).not.toMatch(/Half|2500|7654/u);
  });
});

describe("Contributions, while the Feature flag is off", () => {
  const offHandler = testApp();

  it("answers 404 to every endpoint, and shows no sharing nor Purchase price", async () => {
    const signUp = async (name: string) =>
      await signUpUser(offHandler, name.toLowerCase(), name);

    const [alice, bob, carol] = await Promise.all([
      signUp("Ann"),
      signUp("Ben"),
      signUp("Cid"),
    ]);

    await befriendUsers(offHandler, alice, bob);
    await befriendUsers(offHandler, alice, carol);

    const { id: wishlistId } = await createWishlist(offHandler, alice);

    const { id } = await addWish(offHandler, alice, wishlistId, {
      title: "A bike",
    });

    const reserved = await callAs(
      offHandler,
      bob,
      "POST",
      `/wishes/${id}/reservation`,
      { comment: null, openToSharing: true, purchasePrice: 1000 }
    );

    await expect(reserved.json()).resolves.toMatchObject({
      openToSharing: false,
      purchasePrice: null,
    });

    const refusals = await Promise.all([
      refusalOf(
        callAs(offHandler, bob, "PUT", `/wishes/${id}/reservation/sharing`, {
          openToSharing: true,
        })
      ),
      refusalOf(
        callAs(
          offHandler,
          bob,
          "PUT",
          `/wishes/${id}/reservation/purchase-price`,
          { purchasePrice: 1000 }
        )
      ),
      refusalOf(
        callAs(offHandler, carol, "POST", `/wishes/${id}/contribution`, NOTHING)
      ),
      refusalOf(
        callAs(offHandler, carol, "PUT", `/wishes/${id}/contribution`, NOTHING)
      ),
      refusalOf(
        callAs(offHandler, carol, "DELETE", `/wishes/${id}/contribution`)
      ),
    ]);

    expect(refusals).toStrictEqual(
      Array.from({ length: 5 }, () => ({ status: 404, tag: "FeatureOff" }))
    );
    await expect(
      reservationSeenBy(offHandler, carol, alice.handle, id)
    ).resolves.toMatchObject({
      contributions: [],
      openToSharing: false,
      purchasePrice: null,
    });
  });
});
