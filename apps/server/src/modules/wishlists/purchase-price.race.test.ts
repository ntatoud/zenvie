import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  addWish,
  befriendUsers,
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

describe.skipIf(!hasRacePostgres)(
  "racing amounts under a Purchase price",
  () => {
    const database = makeRaceDatabase();

    const handler = testApp(withFlagsOn(["contributions"], database.layer));

    afterAll(async () => {
      await database.drop();
    });

    let round = 0;

    const pricedReservation = async (purchasePrice: number) => {
      round += 1;

      const signUp = async (name: string) =>
        await signUpUser(handler, `price_${name}${String(round)}`, name);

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

      const { id } = await addWish(handler, alice, wishlist.id, {
        title: "A bike",
      });

      await callAs(handler, bob, "POST", `/wishes/${id}/reservation`, {
        comment: null,
        openToSharing: true,
      });
      await callAs(
        handler,
        bob,
        "PUT",
        `/wishes/${id}/reservation/purchase-price`,
        {
          purchasePrice,
        }
      );

      return { bob, carol, dave, wishId: id };
    };

    const give = (user: TestUser, wishId: string, amount: number) => async () =>
      await statusOf(
        callAs(handler, user, "POST", `/wishes/${wishId}/contribution`, {
          amount,
          comment: null,
        })
      );

    const raise =
      (user: TestUser, wishId: string, amount: number) => async () =>
        await statusOf(
          callAs(handler, user, "PUT", `/wishes/${wishId}/contribution`, {
            amount,
            comment: null,
          })
        );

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

    it("lets one of two new Contributions in when both would pass the Purchase price", async () => {
      const { carol, dave, wishId } = await pricedReservation(10_000);

      const statuses = await queuedAfter(
        wishId,
        give(carol, wishId, 6000),
        give(dave, wishId, 6000)
      );

      expect(statuses).toStrictEqual([201, 409]);
    });

    it("lets one of a raise and a new Contribution in when both would pass the Purchase price", async () => {
      const { carol, dave, wishId } = await pricedReservation(10_000);

      await give(carol, wishId, 2000)();

      const statuses = await queuedAfter(
        wishId,
        raise(carol, wishId, 6000),
        give(dave, wishId, 6000)
      );

      expect(statuses).toStrictEqual([200, 409]);
    });

    it("lets one of two raises in when both would pass the Purchase price", async () => {
      const { carol, dave, wishId } = await pricedReservation(10_000);

      await give(carol, wishId, 1000)();
      await give(dave, wishId, 1000)();

      const statuses = await queuedAfter(
        wishId,
        raise(dave, wishId, 6000),
        raise(carol, wishId, 6000)
      );

      expect(statuses).toStrictEqual([200, 409]);
    });

    it("checks a Contribution queued behind a lower Purchase price against the new one", async () => {
      const { bob, carol, wishId } = await pricedReservation(10_000);

      const statuses = await queuedAfter(
        wishId,
        async () =>
          await statusOf(
            callAs(
              handler,
              bob,
              "PUT",
              `/wishes/${wishId}/reservation/purchase-price`,
              { purchasePrice: 5000 }
            )
          ),
        give(carol, wishId, 6000)
      );

      expect(statuses).toStrictEqual([200, 409]);
    });
  }
);
