import { Schema, SchemaTransformation } from "effect";

import { validationMessage } from "#/validation-message.ts";

export const FEEDBACK_TEXT_MIN_LENGTH = 10;

export const FEEDBACK_TEXT_MAX_LENGTH = 2000;

/** The most Feedback a User sends in `FEEDBACK_WINDOW_HOURS`, to lower after launch. */
export const FEEDBACK_LIMIT = 30;

export const FEEDBACK_WINDOW_HOURS = 24;

export const FeedbackKind = Schema.Literals(["bug", "idea", "other"]);

/** The text of a Feedback: trimmed, 10 to 2,000 characters. */
export const FeedbackText = Schema.String.pipe(
  Schema.decode(SchemaTransformation.trim())
).check(
  Schema.isMinLength(
    FEEDBACK_TEXT_MIN_LENGTH,
    validationMessage("validation_feedback_text_too_short", {
      min: FEEDBACK_TEXT_MIN_LENGTH,
    })
  ),
  Schema.isMaxLength(
    FEEDBACK_TEXT_MAX_LENGTH,
    validationMessage("validation_feedback_text_too_long", {
      max: FEEDBACK_TEXT_MAX_LENGTH,
    })
  )
);

// Each value of the context is short: a longer one is no browser's.
const CONTEXT_VALUE_MAX_LENGTH = 200;

const ContextValue = Schema.String.check(
  Schema.isNonEmpty(),
  Schema.isMaxLength(CONTEXT_VALUE_MAX_LENGTH)
);

/**
 * Where the Feedback was sent from, as the web app sees it. Nothing in it
 * identifies the User.
 */
export const FeedbackContext = Schema.Struct({
  /** The browser and its version, as `Firefox 133`. */
  browser: ContextValue,
  device: Schema.Literals(["phone", "tablet", "desktop"]),
  /** An installed PWA, or a browser tab. */
  display: Schema.Literals(["pwa", "tab"]),
  /** The Language the app is shown in, as `fr`. */
  locale: ContextValue,
  /** The OS and its version, as `iOS 18.1`. */
  os: ContextValue,
  /** The route pattern, as `/wishlists/$id`, never the URL. */
  route: ContextValue,
  /** The version of the app, as its footer shows it. */
  version: ContextValue,
});

export const FeedbackInput = Schema.Struct({
  context: FeedbackContext,
  kind: FeedbackKind,
  text: FeedbackText,
});

/**
 * Feedback refused: the User sent `FEEDBACK_LIMIT` in the last
 * `FEEDBACK_WINDOW_HOURS`. `retryAt` is when they can send again.
 */
export const FeedbackLimitReached = Schema.TaggedStruct(
  "FeedbackLimitReached",
  { retryAt: Schema.DateTimeUtcFromDate }
);

/**
 * Feedback sent: the URL of the issue it filed, or null where Feedback is
 * only logged (Deploy Previews and local runs).
 */
export const FeedbackSent = Schema.Struct({
  issueUrl: Schema.NullOr(Schema.String),
});

/**
 * Feedback not sent: GitHub failed to file its issue. It does not count
 * toward the limit, so the User can try again, unless GitHub may have filed
 * it all the same (a timeout, a lost answer).
 */
export const FeedbackNotFiled = Schema.TaggedStruct("FeedbackNotFiled", {});
