import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
  OpenApi,
} from "effect/http-api";

import { Authenticated } from "#/auth/authenticated.ts";
import { documented } from "#/auth/permissions.ts";
import {
  FeedbackInput,
  FeedbackLimitReached,
  FeedbackNotFiled,
  FeedbackSent,
} from "#/feedback/feedback.ts";
import { HTTP_BAD_GATEWAY, HTTP_TOO_MANY_REQUESTS } from "#/http-status.ts";

export class FeedbackApi extends HttpApiGroup.make("feedback")
  .add(
    HttpApiEndpoint.post("send", "/feedback", {
      error: [
        FeedbackLimitReached.pipe(HttpApiSchema.status(HTTP_TOO_MANY_REQUESTS)),
        FeedbackNotFiled.pipe(HttpApiSchema.status(HTTP_BAD_GATEWAY)),
      ],
      payload: FeedbackInput,
      success: FeedbackSent,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "feedback:send",
          "Sends a Feedback: a Bug, an Idea or Other, with its text (10 to 2,000 characters) and where it was sent from. In production it files a public issue on GitHub and answers its URL; elsewhere it only logs the issue and answers a null URL. 400 when the text breaks its rules; 429 FeedbackLimitReached, with when the User can send again, past 30 in 24 hours; 502 FeedbackNotFiled when GitHub fails, which does not count toward the limit unless GitHub may have filed the issue all the same (a timeout, a lost answer)."
        )
      )
  )
  .annotateMerge(
    OpenApi.annotations({
      description:
        "Feedback on the app, from a signed-in User. Without a Session, every endpoint answers 401.",
    })
  ) {}
