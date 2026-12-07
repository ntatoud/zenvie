import { EmailDelivery, Proofs } from "@yielded/auth";
import { Effect, Layer, Redacted } from "effect";

import { baseLocale, isLocale } from "@zenvie/i18n/runtime";

import { AppUrl } from "#/env.ts";
import { Emails, passwordResetEmail } from "#/modules/emails/index.ts";

/** The page a Reset email's link opens; the next ticket builds it. */
const RESET_PATH = "/reset-password";

// yielded's link sits on a placeholder origin (`auth.ts`): its proof moves
// to `AppUrl`'s reset page, as the `token` the page reads.
const resetUrlOn = (appUrl: URL, link: string): string => {
  const url = new URL(RESET_PATH, appUrl);

  url.searchParams.set("token", new URL(link).hash.slice(1));

  return url.href;
};

/**
 * How yielded sends a Reset email: in the Language of the request (ADR 0015),
 * through `Emails`, awaited by the request: Netlify may freeze the function
 * once it has answered, and a send yielded queued would die with it.
 */
export const ResetEmailLive = Layer.mergeAll(
  Layer.effect(
    EmailDelivery.EmailRenderer,
    Effect.gen(function* ResetEmailRenderer() {
      const appUrl = yield* AppUrl;

      return {
        render: Effect.fn("ResetEmail.render")(function* render(template) {
          // yielded words a code too; we only send links.
          if (template.content._tag !== "Link") {
            return yield* Effect.die("A Reset email holds a link");
          }

          const language = isLocale(template.locale)
            ? template.locale
            : baseLocale;

          const email = yield* passwordResetEmail(
            resetUrlOn(appUrl, Redacted.value(template.content.url)),
            language
          ).pipe(Effect.orDie);

          return {
            html: Redacted.make(email.html),
            subject: email.subject,
            text: Redacted.make(email.text),
          };
        }),
      };
    })
  ),
  Layer.effect(
    EmailDelivery.EmailDelivery,
    Effect.gen(function* ResetEmailDelivery() {
      const emails = yield* Emails;

      return {
        send: (message) =>
          emails
            .send({
              html:
                message.html === undefined ? "" : Redacted.value(message.html),
              subject: message.subject,
              text: Redacted.value(message.text),
              to: message.to,
            })
            .pipe(
              Effect.mapError(() => EmailDelivery.EmailAcceptanceUnknown.make())
            ),
      };
    })
  ),
  Proofs.ProofDispatchScheduler.layerInline
);
