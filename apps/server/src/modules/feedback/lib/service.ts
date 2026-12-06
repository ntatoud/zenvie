import { Context, DateTime, Duration, Effect, Layer, Option } from "effect";
import { SqlClient } from "effect/sql";

import {
  FEEDBACK_LIMIT,
  FEEDBACK_WINDOW_HOURS,
  FeedbackLimitReached,
  FeedbackNotFiled,
} from "@zenvie/contracts/feedback/feedback";
import type {
  FeedbackInput,
  FeedbackSent,
} from "@zenvie/contracts/feedback/feedback";

import { GithubApp } from "#/env.ts";
import { inTransaction } from "#/modules/database/index.ts";
import { makeGithubIssues } from "#/modules/feedback/lib/github.ts";
import type { IssueNotFiled } from "#/modules/feedback/lib/github.ts";
import { feedbackIssue } from "#/modules/feedback/lib/issue.ts";
import type { FeedbackIssue } from "#/modules/feedback/lib/issue.ts";
import { makeFeedbackQueries } from "#/modules/feedback/lib/queries.ts";

const WINDOW = Duration.hours(FEEDBACK_WINDOW_HOURS);

/**
 * `feedback_sends` keeps who sent one and when, never what. A send GitHub
 * surely did not file does not count toward the limit.
 */
export class Feedback extends Context.Service<
  Feedback,
  {
    readonly send: (
      userId: string,
      input: typeof FeedbackInput.Type
    ) => Effect.Effect<
      typeof FeedbackSent.Type,
      typeof FeedbackLimitReached.Type | typeof FeedbackNotFiled.Type
    >;
  }
>()("@zenvie/server/feedback/Feedback") {
  static readonly layer = Layer.effect(
    Feedback,
    Effect.gen(function* layer() {
      const queries = yield* makeFeedbackQueries;
      const sql = yield* SqlClient.SqlClient;

      const fileIssue: (
        issue: FeedbackIssue
      ) => Effect.Effect<string | null, IssueNotFiled> = yield* Option.match(
        yield* GithubApp,
        {
          onNone: () =>
            Effect.succeed((issue: FeedbackIssue) =>
              Effect.logInfo("Feedback not filed", issue).pipe(Effect.as(null))
            ),
          onSome: makeGithubIssues,
        }
      );

      // The lock on the User holds the limit when two sends race.
      const reserveSend = Effect.fn("Feedback.reserveSend")(
        function* reserveSend(userId: string, now: DateTime.Utc) {
          yield* queries.lockUser(userId);

          const since = DateTime.subtractDuration(now, WINDOW);

          const sent = yield* queries.sentSince(
            userId,
            DateTime.toDateUtc(since)
          );

          if (sent.count >= FEEDBACK_LIMIT && sent.first !== null) {
            return yield* Effect.fail(
              FeedbackLimitReached.make({
                retryAt: DateTime.addDuration(
                  DateTime.fromDateUnsafe(sent.first),
                  WINDOW
                ),
              })
            );
          }

          return yield* queries.insert(userId, DateTime.toDateUtc(now));
        },
        inTransaction(sql)
      );

      const send = Effect.fn("Feedback.send")(function* send(
        userId: string,
        input: typeof FeedbackInput.Type
      ) {
        const now = yield* DateTime.now;

        yield* reserveSend(userId, now);

        // Every User's rows past the window, outside the User's lock: no
        // row outlives the window by more than the next send.
        yield* queries.prune(
          DateTime.toDateUtc(DateTime.subtractDuration(now, WINDOW))
        );

        // A send whose issue GitHub may have filed stays counted: a retry
        // would file it twice, past the limit.
        const issueUrl = yield* fileIssue(feedbackIssue(input)).pipe(
          Effect.tapError(({ mayBeFiled }) =>
            mayBeFiled
              ? Effect.void
              : queries.release(userId, DateTime.toDateUtc(now))
          ),
          Effect.mapError(() => FeedbackNotFiled.make({}))
        );

        return { issueUrl };
      });

      return Feedback.of({ send });
    })
  );
}
