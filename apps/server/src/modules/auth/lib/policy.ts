import { randomBytes } from "node:crypto";

import { EmailDelivery, Password, Proofs } from "@yielded/auth";
import { Effect, Layer, Redacted } from "effect";

import { PASSWORD_MIN_LENGTH } from "@zenvie/contracts/auth/sign-up";

const PROOF_KEY_BYTES = 32;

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

export const NotOfferedLive = Layer.mergeAll(
  Layer.succeed(Password.PasswordActionEvidence, {
    verify: () => Effect.fail(Password.PasswordUnavailable.make({})),
  }),
  Layer.succeed(EmailDelivery.EmailDelivery, {
    send: () => Effect.fail(EmailDelivery.EmailNotAccepted.make({})),
  }),
  Layer.unwrap(
    Effect.sync(() =>
      Proofs.ProofKeys.layer({
        activeKeyId: "unused",
        keys: [
          {
            id: "unused",
            material: Redacted.make(
              randomBytes(PROOF_KEY_BYTES).toString("base64url")
            ),
          },
        ],
      })
    )
  )
);
