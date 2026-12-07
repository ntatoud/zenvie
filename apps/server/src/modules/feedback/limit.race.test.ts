import { afterAll, describe, expect, it } from "vite-plus/test";

import { FEEDBACK_LIMIT } from "@zenvie/contracts/feedback/feedback";

import {
  callAs,
  feedbackBody,
  hasRacePostgres,
  makeRaceDatabase,
  sendFeedbackTimes,
  signUpUser,
  testApp,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

describe.skipIf(!hasRacePostgres)("racing two Feedback sends", () => {
  const database = makeRaceDatabase();

  const handler = testApp(database.layer);

  afterAll(async () => {
    await database.drop();
  });

  const send = async (user: TestUser) =>
    await callAs(handler, user, "POST", "/feedback", feedbackBody());

  it("lets only one past the limit's last place", async () => {
    const user = await signUpUser(handler, "race_feedback");

    await sendFeedbackTimes(handler, user, FEEDBACK_LIMIT - 1);

    const release = await database.holdRow("users", user.id);

    const first = send(user);
    const second = send(user);

    await database.untilWaiting(2);
    await release();

    const responses = await Promise.all([first, second]);

    const statuses = responses
      .map(({ status }) => status)
      .toSorted((a, b) => a - b);

    expect(statuses).toStrictEqual([200, 429]);
  });
});
