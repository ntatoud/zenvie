import { Effect } from "effect";

import type { Locale } from "@zenvie/i18n/runtime";

import { EmailNotSent } from "#/modules/emails/lib/email.ts";
import type { Email } from "#/modules/emails/lib/email.ts";

/**
 * The Reset email holding `resetUrl`, rendered by `@zenvie/emails`, without
 * its address: yielded addresses it. One it fails to render is one not sent.
 */
export const passwordResetEmail = (
  resetUrl: string,
  language: Locale
): Effect.Effect<Omit<Email, "to">, EmailNotSent> =>
  Effect.tryPromise({
    catch: (cause) => new EmailNotSent({ cause }),
    try: async () => {
      // Imported on send, as the Welcome email is: Node's type stripping
      // cannot load the `.tsx` component.
      const { renderPasswordResetEmail } =
        await import("@zenvie/emails/password-reset");

      return await renderPasswordResetEmail({ resetUrl }, language);
    },
  }).pipe(Effect.withSpan("Emails.renderPasswordReset"));
