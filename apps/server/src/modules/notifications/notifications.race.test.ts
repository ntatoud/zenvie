import { Layer, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { Notification } from "@zenvie/contracts/notifications/notification";

import { AppLayer } from "#/app.ts";
import {
  apiRequest as request,
  befriendUsers,
  hasRacePostgres,
  lazyWebHandler,
  makeRaceDatabase,
  signUpUser,
  TestEnv,
  TestEmails,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeList = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(Notification))
);

const decodeId = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }));

const idOf = async (response: Response) => {
  expect(response.status).toBe(201);

  return decodeId(await response.json()).id;
};

// A Secret Wish reserved revives its Wish's one row under the row's lock; a
// list or a markRead reaching the row waits for it. Skipped without
// RACE_DATABASE_URL.
describe.skipIf(!hasRacePostgres)("racing a Secret Wish reserved", () => {
  const database = makeRaceDatabase();

  const { handler, dispose } = lazyWebHandler(() =>
    HttpRouter.toWebHandler(
      AppLayer.pipe(Layer.provide([database.layer, TestEnv, TestEmails])),
      { disableLogger: true }
    )
  );

  afterAll(async () => {
    await dispose();
    await database.drop();
  });

  let users = 0;

  const signUp = async (name: string) => {
    users += 1;

    return await signUpUser(handler, `race_${name}_${users}`, name);
  };

  const call = async (
    user: TestUser,
    method: "DELETE" | "GET" | "POST",
    path: string,
    body?: ApiBody
  ) => await handler(request(method, path, user.cookie, body));

  const reserve = async (user: TestUser, wishId: string) =>
    await call(user, "POST", `/wishes/${wishId}/reservation`, {
      comment: null,
    });

  const listOf = async (user: TestUser) => {
    const response = await call(user, "GET", "/notifications");
    expect(response.status).toBe(200);

    return decodeList(await response.json()).filter(
      ({ kind }) => kind === "secret-wish-reserved"
    );
  };

  /**
   * Bob's Secret Wish on Alice's Wishlist, reserved by Carol then cancelled:
   * Bob's Notification about it stays as a hidden row, which Dave's
   * Reservation revives.
   */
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

    const wishlistId = await idOf(
      await call(alice, "POST", "/wishlists", {
        audience: { kind: "all-friends" },
        currency: "EUR",
        name: "Birthday",
      })
    );

    const wishId = await idOf(
      await call(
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
      )
    );

    await reserve(carol, wishId);
    const [notification] = await listOf(bob);
    await call(carol, "DELETE", `/wishes/${wishId}/reservation`);

    return { bob, dave, notificationId: notification?.id ?? "", wishId };
  };

  it("keeps the row a list judges while a Reservation revives it", async () => {
    const { bob, dave, notificationId, wishId } = await cancelledSecretWish();

    // The Reservation waits on the row first; the list starts while it waits.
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
