import { Effect, Schema } from "effect";

import { RedirectSearch } from "#/modules/auth/redirect.ts";

/** Step 2 of Sign-up; step 1 leaves it out. Any other value is dropped, not an error page. */
const Step = Schema.Literal(2).pipe(
  Schema.catchDecoding(() => Effect.succeedNone)
);

/**
 * The search params of `/sign-up`: where to land once signed up, and the step,
 * so browser Back moves from step 2 to step 1. Only the step: the values typed
 * on step 1, the password among them, stay in the page.
 */
export const SignUpSearch = Schema.Struct({
  ...RedirectSearch.fields,
  step: Schema.optionalKey(Step),
});

export const withStep =
  (step: 2 | undefined) =>
  <Search extends object>(previous: Search) => ({ ...previous, step });
