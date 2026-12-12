import { describe, expect, it } from "vite-plus/test";

import { renderPasswordResetEmail } from "#/emails/password-reset.tsx";

const RESET_URL = "https://zenvie.example/reset-password#eal1.abc";

describe("the Reset email", () => {
  it("links to the reset page in HTML", async () => {
    const { html, subject } = await renderPasswordResetEmail(
      { resetUrl: RESET_URL },
      "en"
    );

    expect(subject).toBe("Reset your Zenvie password");
    expect(html).toContain(`href="${RESET_URL}"`);
    expect(html).toContain("Choose a new password");
  });

  it("says the same in plain text, with the link and how long it works", async () => {
    const { text } = await renderPasswordResetEmail(
      { resetUrl: RESET_URL },
      "en"
    );

    expect(text).toContain(RESET_URL);
    expect(text).toContain("for one hour");
    expect(text).not.toContain("<");
  });

  it("is worded in the given Language", async () => {
    const { html, subject, text } = await renderPasswordResetEmail(
      { resetUrl: RESET_URL },
      "fr"
    );

    expect(subject).toBe("Réinitialisez votre mot de passe Zenvie");
    expect(html).toContain('lang="fr"');
    expect(text).toContain("pendant une heure");
  });
});
