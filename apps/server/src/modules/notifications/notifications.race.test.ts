import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { Notification } from "@zenvie/contracts/notifications/notification";

import {
  befriendUsers,
  bodyOf,
  callAs,
  createWishlist,
  hasRacePostgres,
  makeRaceDatabase,
  signUpNext,
  testApp,
} from "#/test/harness.ts";
import type { ApiBody, TestUser } from "#/test/harness.ts";

describe.skipIf(!hasRacePostgres)("racing a Secret Wish reserved", () => {
  const database = makeRaceDatabase();

  const handler = testApp(database.layer);

  afterAll(async () => {
    await database.drop();
  });

  const signUp = async (name: string) =>
    await signUpNext(handler, `race_${name}`, name);

  const call = async (
    user: TestUser,
    method: "DELETE" | "GET" | "POST",
    path: string,
    body?: ApiBody
  ) => await callAs(handler, user, method, path, body);

  const reserve = async (user: TestUser, wishId: string) =>
    await call(user, "POST", `/wishes/${wishId}/reservation`, {
      comment: null,
    });

  const listOf = async (user: TestUser) => {
    const notifications = await bodyOf(
      Schema.Array(Notification),
      call(user, "GET", "/notifications")
    );

    return notifications.filter(({ kind }) => kind === "secret-wish-reserved");
  };

  const cancelledSecretWish = async () => {
    const [alice, bob, carol, dave] = await Promise.all(
      ["alice", "bob", "carol", "dave"].map(signUp)
    );

    if (!(alice && bob && carol && dave)) {
      throw new Error("Four Users");
    }

    await Promise.all(
      [bob, carol, dave].map(async (friend) => {
        await befriendUsers(handler, alice, friend);
      })
    );

    const { id: wishlistId } = await createWishlist(handler, alice, {
      audience: { kind: "all-friends" },
    });

    const { id: wishId } = await bodyOf(
      Schema.Struct({ id: Schema.String }),
      call(
        bob,
        "POST",
        `/friends/${alice.handle}/wishlists/${wishlistId}/secret-wishes`,
        {
          imageUrl: null,
          note: null,
          price: null,
          reserve: false,
          title: "Concert tickets",
          url: null,
        }
      ),
      201
    );

    await reserve(carol, wishId);
    const [notification] = await listOf(bob);
    await call(carol, "DELETE", `/wishes/${wishId}/reservation`);

    return { bob, dave, notificationId: notification?.id ?? "", wishId };
  };

  it("keeps the row a list judges while a Reservation revives it", async () => {
    const { bob, dave, notificationId, wishId } = await cancelledSecretWish();

    const release = await database.holdRow("notifications", notificationId);
    const reserved = reserve(dave, wishId);
    await database.untilWaiting(1);
    const listed = listOf(bob);
    await database.untilWaiting(2);
    await release();

    const reservation = await reserved;
    expect(reservation.status).toBe(201);
    await listed;
    await expect(listOf(bob)).resolves.toMatchObject([
      { id: notificationId, read: false, reserver: { handle: dave.handle } },
    ]);
  });

  it("keeps one row when a markRead races a Reservation reviving it", async () => {
    const { bob, dave, notificationId, wishId } = await cancelledSecretWish();

    const release = await database.holdRow("notifications", notificationId);
    const reserved = reserve(dave, wishId);
    await database.untilWaiting(1);
    const read = call(bob, "POST", `/notifications/${notificationId}/read`);
    await database.untilWaiting(2);
    await release();

    const [reservation, marked] = await Promise.all([reserved, read]);
    expect(reservation.status).toBe(201);
    expect(marked.status).toBe(204);
    await expect(listOf(bob)).resolves.toMatchObject([
      { id: notificationId, read: true },
    ]);
  });
});
