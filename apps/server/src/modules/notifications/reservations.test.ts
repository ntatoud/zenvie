import { Layer, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  Notification,
  UnreadCount,
} from "@zenvie/contracts/notifications/notification";

import { AppLayer } from "#/app.ts";
import {
  apiRequest as request,
  befriendUsers,
  lazyWebHandler,
  signUpUser,
  TEST_PASSWORD,
  TestDatabase,
  TestEnv,
  TestEmails,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeList = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(Notification))
);

const decodeCount = Schema.decodeUnknownSync(UnreadCount);

const decodeId = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }));

const { handler, dispose } = lazyWebHandler(() =>
  HttpRouter.toWebHandler(
    AppLayer.pipe(Layer.provide([TestDatabase, TestEnv, TestEmails])),
    { disableLogger: true }
  )
);

let users = 0;

/** A new User named `name`, their Handle unique to the file. */
const signUp = async (name: string): Promise<TestUser> => {
  users += 1;

  return await signUpUser(handler, `${name.toLowerCase()}_${users}`, name);
};

/** `request`'s response, or a throw when it answers another status. */
const send = async (status: number, ...args: Parameters<typeof request>) => {
  const response = await handler(request(...args));
  expect(response.status, `${args[0]} ${args[1]}`).toBe(status);

  return response;
};

/** `user`'s Notifications, newest first, without their id and time. */
const notificationsOf = async (user: TestUser) => {
  const response = await send(200, "GET", "/notifications", user.cookie);

  return decodeList(await response.json()).map(
    ({ id: _id, updatedAt: _updatedAt, ...notification }) => notification
  );
};

const unreadCountOf = async (user: TestUser) => {
  const response = await send(
    200,
    "GET",
    "/notifications/unread-count",
    user.cookie
  );

  const { count } = decodeCount(await response.json());

  return count;
};

const book = {
  imageUrl: null,
  note: "The paperback",
  price: 1999,
  title: "A book",
  url: "https://example.com/book",
} satisfies ApiBody;

const newWishlist = async (owner: TestUser, name = "Birthday") => {
  const response = await send(201, "POST", "/wishlists", owner.cookie, {
    currency: "EUR",
    name,
  });

  return decodeId(await response.json()).id;
};

const newWish = async (owner: TestUser, wishlistId: string, title: string) => {
  const response = await send(
    201,
    "POST",
    `/wishlists/${wishlistId}/wishes`,
    owner.cookie,
    { ...book, title }
  );

  return decodeId(await response.json()).id;
};

const reserve = async (user: TestUser, wishId: string) =>
  await send(201, "POST", `/wishes/${wishId}/reservation`, user.cookie, {
    comment: null,
  });

const edit = async (owner: TestUser, wishId: string, changes: ApiBody) =>
  await send(200, "PUT", `/wishes/${wishId}`, owner.cookie, {
    ...book,
    title: "Lego",
    ...changes,
  });

/**
 * Alice owns a Wishlist with the Wish "Lego", which her Friend Bob reserved;
 * Carol is her Friend too, and reserved nothing. Both read that it was shared.
 */
const reservedWish = async () => {
  const alice = await signUp("Alice");
  const bob = await signUp("Bob");
  const carol = await signUp("Carol");
  await befriendUsers(handler, alice, bob);
  await befriendUsers(handler, alice, carol);
  const wishlistId = await newWishlist(alice);
  const wishId = await newWish(alice, wishlistId, "Lego");
  await reserve(bob, wishId);
  await send(204, "POST", "/notifications/read-all", bob.cookie);
  await send(204, "POST", "/notifications/read-all", carol.cookie);

  return { alice, bob, carol, wishId, wishlistId };
};

/** `user`'s Notifications but those about a new Friend or a shared Wishlist. */
const reservationNotificationsOf = async (user: TestUser) => {
  const notifications = await notificationsOf(user);

  return notifications.filter(
    ({ kind }) => kind !== "new-friend" && kind !== "shared-wishlist"
  );
};

describe("/api/notifications, Reservation Notifications", () => {
  afterAll(dispose);

  describe("/api/notifications, a reserved Wish changed", () => {
    it("tells the User who reserved it, never the Owner or another Friend", async () => {
      const { alice, bob, carol, wishId } = await reservedWish();

      await edit(alice, wishId, { title: "Lego castle" });

      await expect(reservationNotificationsOf(bob)).resolves.toStrictEqual([
        {
          kind: "wish-changed",
          ownerName: "Alice",
          read: false,
          wishTitle: "Lego castle",
        },
      ]);
      await expect(reservationNotificationsOf(alice)).resolves.toStrictEqual(
        []
      );
      await expect(reservationNotificationsOf(carol)).resolves.toStrictEqual(
        []
      );
    });

    it.each([
      ["link", { url: "https://example.com/other" }],
      ["price", { price: 2999 }],
      ["note", { note: "The hardback" }],
    ])("tells them of a new %s", async (_field, changes) => {
      const { alice, bob, wishId } = await reservedWish();

      await edit(alice, wishId, changes);

      await expect(reservationNotificationsOf(bob)).resolves.toMatchObject([
        { kind: "wish-changed", wishTitle: "Lego" },
      ]);
    });

    it("merges repeated edits into one unread Notification, with the latest title", async () => {
      const { alice, bob, wishId } = await reservedWish();

      await edit(alice, wishId, { title: "Lego castle" });
      await edit(alice, wishId, { title: "Lego ship" });

      await expect(reservationNotificationsOf(bob)).resolves.toMatchObject([
        { kind: "wish-changed", wishTitle: "Lego ship" },
      ]);
      await expect(unreadCountOf(bob)).resolves.toBe(1);
    });

    it("tells nothing when the content is the same, or the Wish is not reserved", async () => {
      const { alice, bob, wishId, wishlistId } = await reservedWish();
      const free = await newWish(alice, wishlistId, "Puzzle");

      await edit(alice, wishId, { title: "Lego" });
      await edit(alice, free, { title: "Big puzzle" });

      await expect(reservationNotificationsOf(bob)).resolves.toStrictEqual([]);
    });

    it("hides once the User no longer holds the Reservation", async () => {
      const { alice, bob, wishId } = await reservedWish();
      await edit(alice, wishId, { title: "Lego castle" });

      await send(204, "DELETE", `/wishes/${wishId}/reservation`, bob.cookie);

      await expect(reservationNotificationsOf(bob)).resolves.toStrictEqual([]);
      await expect(unreadCountOf(bob)).resolves.toBe(0);
    });
  });

  describe("/api/notifications, a reserved Wish archived", () => {
    it("tells the User who reserved it, with the reason", async () => {
      const { alice, bob, carol, wishId } = await reservedWish();

      await send(200, "POST", `/wishes/${wishId}/archive`, alice.cookie, {
        reason: "AlreadyHave",
      });

      await expect(reservationNotificationsOf(bob)).resolves.toStrictEqual([
        {
          kind: "wish-archived",
          ownerName: "Alice",
          read: false,
          reason: "AlreadyHave",
          wishTitle: "Lego",
        },
      ]);
      await expect(reservationNotificationsOf(alice)).resolves.toStrictEqual(
        []
      );
      await expect(reservationNotificationsOf(carol)).resolves.toStrictEqual(
        []
      );
    });
  });

  describe("/api/notifications, a reserved Wish deleted", () => {
    it("tells the User who reserved it", async () => {
      const { alice, bob, carol, wishId } = await reservedWish();

      await send(204, "DELETE", `/wishes/${wishId}`, alice.cookie);

      await expect(reservationNotificationsOf(bob)).resolves.toStrictEqual([
        {
          kind: "wish-deleted",
          ownerName: "Alice",
          read: false,
          wishTitle: "Lego",
        },
      ]);
      await expect(reservationNotificationsOf(alice)).resolves.toStrictEqual(
        []
      );
      await expect(reservationNotificationsOf(carol)).resolves.toStrictEqual(
        []
      );
    });

    it("stays after the User dismisses the Wish from Reserved", async () => {
      const { alice, bob, wishId } = await reservedWish();
      await send(204, "DELETE", `/wishes/${wishId}`, alice.cookie);

      await send(204, "DELETE", `/reservations/${wishId}`, bob.cookie);

      await expect(reservationNotificationsOf(bob)).resolves.toHaveLength(1);
    });
  });

  describe("/api/notifications, a Wishlist deleted", () => {
    it("tells each User who held a Reservation on it, once", async () => {
      const { alice, bob, carol, wishId, wishlistId } = await reservedWish();
      const other = await newWish(alice, wishlistId, "Puzzle");
      await reserve(bob, other);
      const dan = await signUp("Dan");
      await befriendUsers(handler, alice, dan);
      await reserve(dan, await newWish(alice, wishlistId, "Kite"));
      await send(204, "DELETE", `/wishes/${wishId}`, alice.cookie);

      await send(204, "DELETE", `/wishlists/${wishlistId}`, alice.cookie);

      const deleted = {
        kind: "wishlist-deleted",
        ownerName: "Alice",
        read: false,
        wishlistName: "Birthday",
      };

      // Bob was told of the Wish deleted before.
      await expect(reservationNotificationsOf(bob)).resolves.toStrictEqual([
        deleted,
        {
          kind: "wish-deleted",
          ownerName: "Alice",
          read: false,
          wishTitle: "Lego",
        },
      ]);
      await expect(reservationNotificationsOf(dan)).resolves.toStrictEqual([
        deleted,
      ]);
      await expect(reservationNotificationsOf(carol)).resolves.toStrictEqual(
        []
      );
      await expect(reservationNotificationsOf(alice)).resolves.toStrictEqual(
        []
      );
    });

    it("sends nothing for a rename or a new event date", async () => {
      const { alice, bob, wishlistId } = await reservedWish();

      await send(200, "PUT", `/wishlists/${wishlistId}/name`, alice.cookie, {
        name: "Christmas",
      });
      await send(
        200,
        "PUT",
        `/wishlists/${wishlistId}/event-date`,
        alice.cookie,
        { eventDate: "2030-12-25" }
      );

      await expect(reservationNotificationsOf(bob)).resolves.toStrictEqual([]);
    });
  });

  describe("/api/notifications, a Friendship ended", () => {
    it("tells the other User their Reservations were cancelled, never the one who ended it", async () => {
      const { alice, bob, wishId } = await reservedWish();
      const bobsList = await newWishlist(bob);
      await reserve(alice, await newWish(bob, bobsList, "Scarf"));
      await edit(alice, wishId, { title: "Lego castle" });

      await send(204, "DELETE", `/friends/${alice.handle}`, bob.cookie);

      await expect(reservationNotificationsOf(alice)).resolves.toStrictEqual([
        {
          friendName: "Bob",
          kind: "reservations-cancelled",
          read: false,
        },
      ]);
      // The change to Lego hides with its Reservation.
      await expect(reservationNotificationsOf(bob)).resolves.toStrictEqual([]);
    });

    it("tells nothing when the other User held no Reservation", async () => {
      const { alice, carol } = await reservedWish();

      await send(204, "DELETE", `/friends/${carol.handle}`, alice.cookie);

      await expect(reservationNotificationsOf(carol)).resolves.toStrictEqual(
        []
      );
    });
  });

  describe("/api/notifications, a Friend deleted themselves", () => {
    it("tells each Friend who held Reservations on their Wishlists, once", async () => {
      const { alice, bob, carol, wishlistId } = await reservedWish();
      await reserve(bob, await newWish(alice, wishlistId, "Puzzle"));
      const other = await newWishlist(alice, "Christmas");
      await reserve(bob, await newWish(alice, other, "Kite"));

      await send(204, "POST", "/me/delete", alice.cookie, {
        password: TEST_PASSWORD,
      });

      await expect(reservationNotificationsOf(bob)).resolves.toStrictEqual([
        { friendName: "Alice", kind: "friend-left", read: false },
      ]);
      await expect(reservationNotificationsOf(carol)).resolves.toStrictEqual(
        []
      );
    });
  });
});
