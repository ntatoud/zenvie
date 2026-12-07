import { Effect } from "effect";

/** A submit that failed, with the error that made it fail as its `cause`. */
export class SubmitFailedError<Cause = unknown> extends Error {
  public override readonly name = "SubmitFailedError";
  public override readonly cause: Cause | undefined;

  public constructor(message: string, options?: { readonly cause: Cause }) {
    super(message, options);
    this.cause = options?.cause;
  }
}

/**
 * Fails the submit with `message`, the error as its cause: the fallback of an
 * `Effect.catchTags`, or `Effect.catch(failSubmit(message))` when every
 * failure says the same. Generic in the cause, so `Effect.catchTags` still
 * types its other handlers.
 */
export const failSubmit =
  (message: string) =>
  <Cause>(cause: Cause) =>
    Effect.fail(new SubmitFailedError(message, { cause }));
