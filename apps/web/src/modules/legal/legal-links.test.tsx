import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { inFrench, renderRoutes } from "#/lib/test-utils.tsx";
import { PublicLayout } from "#/modules/auth/public-layout.tsx";
import { PreferencesProvider } from "#/modules/preferences/preferences-provider.tsx";

/** A page with no app around it (Sign-in, Sign-up, an Invite link). */
const renderPublicPage = async () =>
  await renderRoutes({
    "/": () => (
      <PreferencesProvider>
        <PublicLayout>
          <p>A form</p>
        </PublicLayout>
      </PreferencesProvider>
    ),
  });

describe("the legal links under a page with no app around it", () => {
  it("link the Legal notice and the Privacy policy", async () => {
    await renderPublicPage();

    const legal = page.getByRole("navigation", { name: "Legal" });

    await expect
      .element(legal.getByRole("link", { name: "Legal notice" }))
      .toHaveAttribute("href", "/legal");
    await expect
      .element(legal.getByRole("link", { name: "Privacy" }))
      .toHaveAttribute("href", "/privacy");
  });

  it("read Mentions légales · Confidentialité in French", async () => {
    inFrench();
    await renderPublicPage();

    await expect
      .element(page.getByRole("navigation", { name: "Informations légales" }))
      .toHaveTextContent("Mentions légales · Confidentialité");
  });
});
