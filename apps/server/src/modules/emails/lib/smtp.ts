import { Effect, Redacted } from "effect";
import { createTransport } from "nodemailer";

import type { SmtpConfig } from "#/env.ts";
import { EmailNotSent } from "#/modules/emails/lib/email.ts";
import type { Email } from "#/modules/emails/lib/email.ts";

export const makeSmtpSend = (smtp: SmtpConfig) => {
  const transport = createTransport(Redacted.value(smtp.url));

  return (email: Email) =>
    Effect.tryPromise({
      catch: (cause) => new EmailNotSent({ cause }),
      try: async () => {
        await transport.sendMail({ ...email, from: smtp.from });
      },
    }).pipe(Effect.withSpan("Emails.send"));
};
