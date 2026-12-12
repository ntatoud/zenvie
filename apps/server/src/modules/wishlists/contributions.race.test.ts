import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { Notification } from "@zenvie/contracts/notifications/notification";

import {
  addWish,
  befriendUsers,
  bodyOf,
  callAs,
  createWishlist,
  hasRacePostgres,
  makeRaceDatabase,
  signUpUser,
  statusOf,
  testApp,
  withFlagsOn,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

describe.skipIf(!hasRacePostgres)("racing a Contribution", () => {
  const database = makeRaceDatabase();

  const handler = testApp(withFlagsOn(["contributions"], database.layer));

  afterAll(async () => {
    await database.drop();
  });

  let round = 0;

  const openReservation = async () => {
    round += 1;

    const signUp = async (name: string) =>
      await signUpUser(handler, `race_${name}${String(round)}`, name);

    const [alice, bob, carol] = await Promise.all([
      signUp("Alice"),
      signUp("Bob"),
      signUp("Carol"),
    ]);

    await befriendUsers(handler, alice, bob);
    await befriendUsers(handler, alice, carol);

    const wishlist = await createWishlist(handler, alice);

    const { id } = await addWish(handler, alice, wishlist.id, {
      title: "A bike",
    });

    await callAs(handler, bob, "POST", `/wishes/${id}/reservation`, {
      comment: null,
      openToSharing: true,
    });

    return { alice, bob, carol, wishId: id };
  };

  const contribute = async (user: TestUser, wishId: string) =>
    await statusOf(
      callAs(handler, user, "POST", `/wishes/${wishId}/contribution`, {
        amount: null,
        comment: null,
      })
    );

  const cancelledFor = async (user: TestUser) => {
    const notifications = await bodyOf(
      Schema.Array(Notification),
      callAs(handler, user, "GET", "/notifications")
    );

    return notifications.filter(({ kind }) => kind === "contribution-cancelled")
      .length;
  };

  const queuedAfter = async (
    wishId: string,
    first: () => Promise<number>,
    second: () => Promise<number>
  ) => {
    const release = await database.holdRow("reservations", wishId, "wish_id");

    const firstStatus = first();

    await database.untilWaiting(1);

    const secondStatus = second();

    await database.untilWaiting(2);
    await release();

    return await Promise.all([firstStatus, secondStatus]);
  };

  it("tells a Friend whose Contribution commits while the Reservation is cancelled", async () => {
    const { bob, carol, wishId } = await openReservation();

    const statuses = await queuedAfter(
      wishId,
      async () => await contribute(carol, wishId),
      async () =>
        await statusOf(
          callAs(handler, bob, "DELETE", `/wishes/${wishId}/reservation`)
        )
    );

    expect(statuses).toStrictEqual([201, 204]);
    await expect(cancelledFor(carol)).resolves.toBe(1);
  });

  it("refuses a Contribution queued behind the close of sharing", async () => {
    const { bob, carol, wishId } = await openReservation();

    const statuses = await queuedAfter(
      wishId,
      async () =>
        await statusOf(
          callAs(handler, bob, "PUT", `/wishes/${wishId}/reservation/sharing`, {
            openToSharing: false,
          })
        ),
      async () => await contribute(carol, wishId)
    );

    expect(statuses).toStrictEqual([200, 409]);
  });

  it("tells a Friend whose Contribution commits while the Friendship of the Reservation ends", async () => {
    const { alice, bob, carol, wishId } = await openReservation();

    const statuses = await queuedAfter(
      wishId,
      async () => await contribute(carol, wishId),
      async () =>
        await statusOf(
          callAs(handler, bob, "DELETE", `/friends/${alice.handle}`)
        )
    );

    expect(statuses).toStrictEqual([201, 204]);
    await expect(cancelledFor(carol)).resolves.toBe(1);
  });
});
