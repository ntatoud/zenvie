import { Clock, Duration, Effect, Layer, Logger, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { afterAll, beforeEach, describe, expect, it } from "vite-plus/test";

import { FEEDBACK_LIMIT } from "@zenvie/contracts/feedback/feedback";

import { AppLayer } from "#/app.ts";
import {
  callAs,
  feedbackBody,
  lazyWebHandler,
  sendFeedbackTimes,
  signUpNext,
  statusOf,
  TestDatabase,
  TestEmails,
  TestEnv,
} from "#/modules/testing/index.ts";
import type { TestUser as User } from "#/modules/testing/index.ts";

// The server's clock runs `shift` ahead of the real one, so a test can let
// the 24 hours of the limit pass.
let shift = Duration.zero;

const shifted = (real: Clock.Clock): Clock.Clock => {
  const millis = () =>
    real.currentTimeMillisUnsafe() + Duration.toMillis(shift);

  const nanos = () => BigInt(millis()) * 1_000_000n;

  return {
    currentTimeMillis: Effect.sync(millis),
    currentTimeMillisUnsafe: millis,
    currentTimeNanos: Effect.sync(nanos),
    currentTimeNanosUnsafe: nanos,
    monotonicTimeNanos: real.monotonicTimeNanos,
    monotonicTimeNanosUnsafe: () => real.monotonicTimeNanosUnsafe(),
    sleep: (duration) => real.sleep(duration),
  };
};

const ShiftedClock = Layer.effect(
  Clock.Clock,
  Clock.clockWith((real) => Effect.succeed(shifted(real)))
);

// What the server logs, each entry its messages.
const logged: unknown[][] = [];

const CapturedLogs = Logger.layer([
  Logger.make(({ message }) => {
    logged.push(Array.isArray(message) ? message : [message]);
  }),
]);

const { handler, dispose } = lazyWebHandler(() =>
  HttpRouter.toWebHandler(
    AppLayer.pipe(
      Layer.provide([
        TestDatabase,
        TestEnv,
        TestEmails,
        ShiftedClock,
        CapturedLogs,
      ])
    ),
    { disableLogger: true }
  )
);

const DAY = Duration.hours(24);

const PAST_THE_DAY = Duration.sum(DAY, Duration.seconds(1));

const signUp = async () => await signUpNext(handler, "feedback_user");

const sendFeedback = async (user: User | undefined, body = feedbackBody()) =>
  await callAs(handler, user, "POST", "/feedback", body);

const statusOfSend = async (user: User | undefined, body = feedbackBody()) =>
  await statusOf(sendFeedback(user, body));

const ACCEPTED_TO_LIMIT = Array.from({ length: FEEDBACK_LIMIT }, () => 200);

const decodeLimitReached = Schema.decodeUnknownSync(
  Schema.TaggedStruct("FeedbackLimitReached", { retryAt: Schema.String })
);

const decodeIssue = Schema.decodeUnknownSync(
  Schema.Struct({
    body: Schema.String,
    labels: Schema.Array(Schema.String),
    title: Schema.String,
  })
);

/** The issue the last Feedback would have filed, as the server logged it. */
const loggedIssue = () =>
  decodeIssue(
    logged.findLast(([message]) => message === "Feedback not filed")?.[1]
  );

describe("feedback", () => {
  beforeEach(() => {
    shift = Duration.zero;
    logged.length = 0;
  });

  afterAll(dispose);

  describe("sending Feedback", () => {
    it("accepts a Feedback from a signed-in User", async () => {
      const user = await signUp();

      await expect(statusOfSend(user)).resolves.toBe(200);
    });

    it("answers no issue URL outside production, where it only logs", async () => {
      const user = await signUp();

      const response = await sendFeedback(user);

      await expect(response.json()).resolves.toStrictEqual({ issueUrl: null });
    });

    it("answers 401 without a Session", async () => {
      await expect(statusOfSend(undefined)).resolves.toBe(401);
    });

    it("takes a text of 10 to 2,000 characters, once trimmed", async () => {
      const user = await signUp();

      const texts = [
        "Too short",
        "a".repeat(2001),
        `  ${"a".repeat(9)}  `,
        "a".repeat(10),
        "a".repeat(2000),
      ];

      const statuses = await Promise.all(
        texts.map(
          async (text) => await statusOfSend(user, feedbackBody({ text }))
        )
      );

      expect(statuses).toStrictEqual([400, 400, 400, 200, 200]);
    });

    it("refuses a kind other than Bug, Idea or Other", async () => {
      const user = await signUp();

      await expect(
        statusOfSend(user, feedbackBody({ kind: "praise" }))
      ).resolves.toBe(400);
    });
  });

  describe("the limit of 30 per User per 24 hours", () => {
    it("refuses the 31st with when the User can send again", async () => {
      const user = await signUp();
      const before = Date.now();

      await expect(
        sendFeedbackTimes(handler, user, FEEDBACK_LIMIT)
      ).resolves.toStrictEqual(ACCEPTED_TO_LIMIT);

      const refused = await sendFeedback(user);

      const after = Date.now();
      const { retryAt } = decodeLimitReached(await refused.json());

      expect(refused.status).toBe(429);
      // 24 hours after the first of the 30.
      expect(Date.parse(retryAt)).toBeGreaterThanOrEqual(
        before + Duration.toMillis(DAY)
      );
      expect(Date.parse(retryAt)).toBeLessThanOrEqual(
        after + Duration.toMillis(DAY)
      );
    });

    it("counts each User apart", async () => {
      const full = await signUp();
      const other = await signUp();

      await sendFeedbackTimes(handler, full, FEEDBACK_LIMIT);

      expect([
        await statusOfSend(full),
        await statusOfSend(other),
      ]).toStrictEqual([429, 200]);
    });

    it("lets the User send again 24 hours after their first", async () => {
      const user = await signUp();

      await sendFeedbackTimes(handler, user, FEEDBACK_LIMIT);
      shift = PAST_THE_DAY;

      await expect(statusOfSend(user)).resolves.toBe(200);
    });

    it("does not count a refused send", async () => {
      const user = await signUp();

      await sendFeedbackTimes(handler, user, FEEDBACK_LIMIT);

      await expect(statusOfSend(user)).resolves.toBe(429);

      shift = PAST_THE_DAY;

      await expect(
        sendFeedbackTimes(handler, user, FEEDBACK_LIMIT + 1)
      ).resolves.toStrictEqual([...ACCEPTED_TO_LIMIT, 429]);
    });
  });

  describe("the issue a Feedback would file", () => {
    it("cuts its title between characters, never inside an emoji", async () => {
      const user = await signUp();
      const text = `${"a".repeat(58)}😀 and the rest`;

      await statusOfSend(user, feedbackBody({ text }));

      expect(loggedIssue().title).toBe(`${"a".repeat(58)}😀…`);
    });

    it("is logged: the text's start as title, the text and its context as body", async () => {
      const user = await signUp();

      const text =
        "When I open a Wishlist shared by @alice the page stays blank until I reload it twice.";

      await statusOfSend(user, feedbackBody({ text }));

      expect(loggedIssue()).toStrictEqual({
        body: [
          "When I open a Wishlist shared by @​alice the page stays blank until I reload it twice.",
          "",
          "---",
          "",
          "- Version: 1.4.0",
          "- Route: `/wishlists/$id`",
          "- Browser: Firefox 133",
          "- OS: Android 15",
          "- Device: phone",
          "- Locale: fr",
          "- Display: Installed app",
        ].join("\n"),
        labels: ["feedback", "triage", "type:bug"],
        title: "When I open a Wishlist shared by @alice the page stays…",
      });
    });

    it("logs nothing that identifies the User", async () => {
      const user = await signUp();

      await statusOfSend(user);

      const logs = JSON.stringify(logged);

      expect(
        [user.id, user.handle, user.email].filter((value) =>
          logs.includes(value)
        )
      ).toStrictEqual([]);
    });

    it("is labelled by its kind, never with a factory label", async () => {
      const user = await signUp();

      const labelsOf = async (kind: string) => {
        await statusOfSend(user, feedbackBody({ kind }));

        return loggedIssue().labels;
      };

      expect([
        await labelsOf("bug"),
        await labelsOf("idea"),
        await labelsOf("other"),
      ]).toStrictEqual([
        ["feedback", "triage", "type:bug"],
        ["feedback", "triage", "type:feature"],
        ["feedback", "triage"],
      ]);
    });
  });
});
