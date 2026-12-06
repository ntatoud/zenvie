import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { inFrench, renderRoutes } from "#/lib/test-utils.tsx";
import { LegalPage } from "#/modules/legal/legal-page.tsx";
import { PrivacyPage } from "#/modules/legal/privacy-page.tsx";
import { PreferencesProvider } from "#/modules/preferences/preferences-provider.tsx";

/** A page alone, under a router for the logo's link and the Preferences for the Language switcher. */
const renderPage = async (Component = LegalPage) =>
  await renderRoutes({
    "/": () => (
      <PreferencesProvider>
        <Component />
      </PreferencesProvider>
    ),
  });

describe("the Legal notice", () => {
  it("names the host, the database, where they run and the law that lets the publisher stay anonymous, in English", async () => {
    await renderPage();

    await expect
      .element(page.getByRole("heading", { level: 1, name: "Legal notice" }))
      .toBeVisible();
    await expect.element(page.getByText(/Netlify, Inc\./u)).toBeVisible();
    await expect.element(page.getByText(/Databricks, Inc\./u)).toBeVisible();
    await expect.element(page.getByText(/Frankfurt/u)).toBeVisible();
    await expect
      .element(page.getByText(/^Last updated: \w{3} \d{1,2}, \d{4}$/u))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: /law No\. 2004-575/u }))
      .toHaveAttribute("href", expect.stringContaining("legifrance.gouv.fr"));
  });

  it("is written in French for a French reader", async () => {
    inFrench();
    await renderPage();

    await expect
      .element(
        page.getByRole("heading", { level: 1, name: "Mentions légales" })
      )
      .toBeVisible();
    await expect.element(page.getByText(/Francfort/u)).toBeVisible();
    await expect
      .element(page.getByText(/^Dernière mise à jour : \d{1,2} \S+ \d{4}$/u))
      .toBeVisible();
  });
});

describe("the legal pages, their way out", () => {
  it("say Back to Zenvie in words above the title, with no page to go back to", async () => {
    await renderPage();

    const back = page.getByRole("link", { name: "Back to Zenvie" });

    await expect.element(back).toHaveAttribute("href", "/");
    await expect.element(back).toHaveTextContent("Back to Zenvie");
  });
});

describe("the legal pages, their footer", () => {
  it("has no legal links, which would point at the pages themselves", async () => {
    await renderPage();
    await expect
      .element(page.getByRole("heading", { level: 1, name: "Legal notice" }))
      .toBeVisible();
    expect(
      page.getByRole("navigation", { name: "Legal" }).elements()
    ).toHaveLength(0);

    await renderPage(PrivacyPage);
    await expect
      .element(page.getByRole("heading", { level: 1, name: "Privacy policy" }))
      .toBeVisible();
    expect(
      page.getByRole("navigation", { name: "Legal" }).elements()
    ).toHaveLength(0);
  });
});

describe("the Privacy policy", () => {
  it("gives a section per item GDPR art. 13 asks for, in English, naming the Data export and deletion as the way to exercise the rights", async () => {
    await renderPage(PrivacyPage);

    await expect
      .element(page.getByRole("heading", { level: 1, name: "Privacy policy" }))
      .toBeVisible();

    const sections = [
      "Controller",
      "What we keep and why",
      "Who receives it",
      "Transfers outside the European Union",
      "How long we keep it",
      "Feedback is public",
      "Cookies",
      "Your rights",
      "Complaint",
      "Automated decisions",
    ];

    await Promise.all(
      sections.map(async (section) => {
        await expect
          .element(page.getByRole("heading", { level: 2, name: section }))
          .toBeVisible();
      })
    );
    await expect.element(page.getByText(/Download my data/u)).toBeVisible();
    await expect.element(page.getByText(/Delete my account/u)).toBeVisible();
  });

  it("is written in French for a French reader", async () => {
    inFrench();
    await renderPage(PrivacyPage);

    await expect
      .element(
        page.getByRole("heading", {
          level: 1,
          name: "Politique de confidentialité",
        })
      )
      .toBeVisible();
    await expect
      .element(page.getByRole("heading", { level: 2, name: "Vos droits" }))
      .toBeVisible();
  });

  it("links the CNIL's complaint form and GitHub's privacy statement", async () => {
    await renderPage(PrivacyPage);

    await expect
      .element(page.getByRole("link", { name: /CNIL/u }))
      .toHaveAttribute("href", "https://www.cnil.fr/fr/plaintes");
    await expect
      .element(page.getByRole("link", { name: /GitHub's privacy statement/u }))
      .toHaveAttribute("href", expect.stringContaining("docs.github.com"));
  });
});
