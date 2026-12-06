import { Context, Duration, Effect, Layer, Option } from "effect";

import { Smtp } from "#/env.ts";
import { EmailNotSent } from "#/modules/emails/lib/email.ts";
import type { Email } from "#/modules/emails/lib/email.ts";
import { makeSmtpSend } from "#/modules/emails/lib/smtp.ts";

// Long enough for an SMTP server to accept a message, short enough that a
// stuck one barely delays the answer to the request that sends it.
const SEND_TIMEOUT = Duration.fromInputUnsafe("5 seconds");

const makeEmails = Effect.gen(function* makeEmails() {
  const transport = Option.match(yield* Smtp, {
    onNone: () => (email: Email) => Effect.logInfo("Email not sent", email),
    onSome: makeSmtpSend,
  });

  return {
    send: (email: Email) =>
      transport(email).pipe(
        Effect.timeoutOrElse({
          duration: SEND_TIMEOUT,
          orElse: () =>
            Effect.fail(
              new EmailNotSent({ cause: new Error("SMTP timed out") })
            ),
        })
      ),
  };
});

/**
 * Outside SMTP environments (a Deploy Preview), emails are only logged. A
 * caller awaits `send`, never forks it: Netlify may freeze the function once
 * it has answered.
 */
export class Emails extends Context.Service<Emails>()(
  "@zenvie/server/emails/Emails",
  {
    make: makeEmails,
  }
) {
  static readonly layer = Layer.effect(Emails, makeEmails);
}
