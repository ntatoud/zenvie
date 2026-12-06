import { Schema } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { Circle } from "@zenvie/contracts/circles/circle";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest as request,
  hasRacePostgres,
  makeRaceDatabase,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";

const decodeCircle = Schema.decodeUnknownSync(Schema.toCodecJson(Circle));

const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));

// Two transactions on a real Postgres, ordered by a third that holds a row
// they need. Skipped without RACE_DATABASE_URL.
describe.skipIf(!hasRacePostgres)("racing a change of Audience", () => {
  const database = makeRaceDatabase();

  const handler = testApp(database.layer);

  afterAll(async () => {
    await database.drop();
  });

  const createCircle = async (cookie: string, name: string) => {
    const response = await handler(
      request("POST", "/circles", cookie, { name })
    );

    expect(response.status).toBe(201);

    return decodeCircle(await response.json()).id;
  };

  it("never deadlocks with a delete of a Circle it names (ADR 0010)", async () => {
    const owner = await signUpUser(handler, "race_owner", "Owner");
    const kept = await createCircle(owner.cookie, "Kept");
    const deleted = await createCircle(owner.cookie, "Deleted");

    const created = await handler(
      request("POST", "/wishlists", owner.cookie, {
        audience: { circleIds: [deleted], friendIds: [], kind: "some" },
        currency: "EUR",
        name: "Birthday",
      })
    );

    expect(created.status).toBe(201);

    const { id } = decodeWishlist(await created.json());

    // The change of Audience waits on the Wishlist's row, holding whatever
    // it locked before it; the Circle's delete starts while it waits.
    const release = await database.holdRow("wishlists", id);

    const change = handler(
      request("PUT", `/wishlists/${id}/audience`, owner.cookie, {
        audience: { circleIds: [kept, deleted], friendIds: [], kind: "some" },
      })
    );

    await database.untilWaiting(1);

    const removal = handler(
      request("DELETE", `/circles/${deleted}`, owner.cookie)
    );

    await database.untilWaiting(2);
    await release();

    const responses = await Promise.all([change, removal]);
    const statuses = responses.map(({ status }) => status);

    // A deadlock (40P01) is a SqlError, a defect, so a 500.
    expect(statuses).toStrictEqual([200, 204]);
  });
});
