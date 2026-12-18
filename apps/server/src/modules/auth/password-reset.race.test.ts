import { Duration, Layer } from "effect";
import { afterAll, describe, expect, it } from "vite-plus/test";

import {
  PASSWORD_RESET_EMAIL_LIMIT,
  PASSWORD_RESET_NETWORK_LIMIT,
} from "@zenvie/contracts/auth/password-reset";

import { ResetAnswerTime } from "#/modules/auth/index.ts";
import { seedReleaseFlags } from "#/modules/feature-flags/index.ts";
import {
  browserHeaders,
  hasRacePostgres,
  makeRaceDatabase,
  recordedEmails,
  signUpUser,
  TEST_APP_URL,
  testApp,
} from "#/test/harness.ts";

const ANSWER_MILLIS = 500;

describe.skipIf(!hasRacePostgres)("racing two Password reset requests", () => {
  const database = makeRaceDatabase();
  const emails = recordedEmails();

  const handler = testApp(
    Layer.effectDiscard(seedReleaseFlags).pipe(
      Layer.provideMerge(database.layer)
    ),
    {
      emails: emails.layer,
      layers: [Layer.succeed(ResetAnswerTime, Duration.millis(ANSWER_MILLIS))],
    }
  );

  afterAll(async () => {
    await database.drop();
  });

  const requestReset = async (email: string, network: string) =>
    await handler(
      new Request(`${TEST_APP_URL}/api/auth/password-reset`, {
        body: JSON.stringify({ email }),
        headers: { ...browserHeaders, "x-nf-client-connection-ip": network },
        method: "POST",
      })
    );

  const requestAll = async (requests: readonly (readonly [string, string])[]) =>
    await Promise.all(
      requests.map(async (request) => await requestReset(...request))
    );

  const race = async (
    first: readonly [string, string],
    second: readonly [string, string]
  ) => {
    const release = await database.holdWrites("password_reset_requests");

    const both = Promise.all([requestReset(...first), requestReset(...second)]);

    await database.untilWaiting(2);
    await release();

    return await both;
  };

  const sentTo = (email: string) =>
    emails.sent.filter(
      ({ subject, to }) =>
        to === email && subject === "Reset your Zenvie password"
    ).length;

  // WARNING: yielded's in-memory buckets hold the extra email back in one process; only the rows prove our limit.
  const admitted = async () =>
    await database.countRows("password_reset_requests");

  it("lets only one request past the last place of an email's limit", async () => {
    await signUpUser(handler, "race_reset");

    await requestAll(
      Array.from(
        { length: PASSWORD_RESET_EMAIL_LIMIT - 1 },
        (_, request) =>
          ["race_reset@example.com", `192.0.2.${request}`] as const
      )
    );

    await race(
      ["race_reset@example.com", "198.51.100.1"],
      ["race_reset@example.com", "198.51.100.2"]
    );

    await expect(admitted()).resolves.toBe(PASSWORD_RESET_EMAIL_LIMIT);
    expect(sentTo("race_reset@example.com")).toBe(PASSWORD_RESET_EMAIL_LIMIT);
  });

  it("lets only one request past the last place of a network's limit", async () => {
    await signUpUser(handler, "race_net_a");
    await signUpUser(handler, "race_net_b");

    const network = "203.0.113.9";
    const before = await admitted();

    await requestAll(
      Array.from(
        { length: PASSWORD_RESET_NETWORK_LIMIT - 1 },
        (_, stranger) => [`stranger${stranger}@example.com`, network] as const
      )
    );

    await race(
      ["race_net_a@example.com", network],
      ["race_net_b@example.com", network]
    );

    expect((await admitted()) - before).toBe(PASSWORD_RESET_NETWORK_LIMIT);
    expect(
      sentTo("race_net_a@example.com") + sentTo("race_net_b@example.com")
    ).toBe(1);
  });
});
