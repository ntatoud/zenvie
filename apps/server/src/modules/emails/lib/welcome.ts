import { Effect } from "effect";

import type { Locale } from "@zenvie/i18n/runtime";

import { EmailNotSent } from "#/modules/emails/lib/email.ts";
import type { Email } from "#/modules/emails/lib/email.ts";

interface WelcomeRecipient {
  readonly email: string;
  readonly displayName: string;
  readonly handle: string;
}

export const welcomeEmail = (
  user: WelcomeRecipient,
  appUrl: URL,
  language: Locale
): Effect.Effect<Email, EmailNotSent> =>
  Effect.tryPromise({
    catch: (cause) => new EmailNotSent({ cause }),
    try: async () => {
      const { renderWelcomeEmail } = await import("@zenvie/emails/welcome");

      return {
        ...(await renderWelcomeEmail(
          {
            appUrl: appUrl.href,
            displayName: user.displayName,
            handle: user.handle,
          },
          language
        )),
        to: user.email,
      };
    },
  }).pipe(Effect.withSpan("Emails.renderWelcome"));
