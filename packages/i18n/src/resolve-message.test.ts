import { describe, expect, it } from "vite-plus/test";

import { paraglideMiddleware } from "#/paraglide/server.js";
import { resolveMessage } from "#/resolve-message.ts";
import type { MessageParams } from "#/resolve-message.ts";

const resolvedDuring = async (
  headers: Readonly<Record<string, string>>,
  message: string,
  params?: MessageParams
): Promise<string> => {
  let resolved = "";

  await paraglideMiddleware(
    new Request("https://zenvie.localhost/sign-up", { headers }),
    () => {
      resolved = resolveMessage(message, params);

      return new Response();
    }
  );

  return resolved;
};

describe(resolveMessage, () => {
  it("words the key a contract check names, with its values", () => {
    expect(resolveMessage("validation_email_too_long", { max: 256 })).toBe(
      "Email address must be 256 characters or fewer."
    );
  });

  it("keeps text the app already wrote", () => {
    expect(resolveMessage("Could not sign you up. Try again.")).toBe(
      "Could not sign you up. Try again."
    );
  });

  it("words it in French for a request whose language cookie says so", async () => {
    await expect(
      resolvedDuring(
        { cookie: "language=fr" },
        "validation_password_too_short",
        {
          min: 12,
        }
      )
    ).resolves.toBe("Le mot de passe doit faire au moins 12 caractères.");
  });

  it("follows Accept-Language without a cookie, and the cookie over it", async () => {
    await expect(
      resolvedDuring(
        { "accept-language": "fr-FR,fr;q=0.9" },
        "validation_email_required"
      )
    ).resolves.toBe("Saisissez votre adresse e-mail.");
    await expect(
      resolvedDuring(
        { "accept-language": "fr-FR", cookie: "language=en" },
        "validation_email_required"
      )
    ).resolves.toBe("Enter your email address.");
  });
});
