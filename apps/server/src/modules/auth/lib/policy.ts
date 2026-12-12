import { Password } from "@yielded/auth";
import { Effect, Layer } from "effect";

import { PASSWORD_MIN_LENGTH } from "@zenvie/contracts/auth/sign-up";

export const NewPasswordLive = Password.NewPasswordCheck.layer({
  ...Password.defaultPasswordPolicy,
  minimumCodePoints: PASSWORD_MIN_LENGTH,
}).pipe(
  Layer.provideMerge(
    Layer.succeed(Password.CompromisedPasswords, {
      check: () => Effect.succeed({ _tag: "Allowed" as const }),
    })
  )
);

/**
 * What yielded needs for an action we do not offer yet: changing a password
 * is never authorized.
 */
export const NotOfferedLive = Layer.succeed(Password.PasswordActionEvidence, {
  verify: () => Effect.fail(Password.PasswordUnavailable.make({})),
});
