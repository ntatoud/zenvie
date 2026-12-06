import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  apiRequest as request,
  createCircle,
  createWishlist,
  hasRacePostgres,
  makeRaceDatabase,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";

// Two transactions on a real Postgres, ordered by a third that holds a row
// they need. Skipped without RACE_DATABASE_URL.
describe.skipIf(!hasRacePostgres)("racing a change of Audience", () => {
  const database = makeRaceDatabase();

  const handler = testApp(database.layer);

  afterAll(async () => {
    await database.drop();
  });

  it("never deadlocks with a delete of a Circle it names (ADR 0010)", async () => {
    const owner = await signUpUser(handler, "race_owner", "Owner");
    const { id: kept } = await createCircle(handler, owner, "Kept");
    const { id: deleted } = await createCircle(handler, owner, "Deleted");

    const { id } = await createWishlist(handler, owner, {
      audience: { circleIds: [deleted], friendIds: [], kind: "some" },
    });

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
