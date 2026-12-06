import { Schema } from "effect";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { bodies, stubApi } from "#/lib/test-utils.tsx";
import {
  ada,
  renderAccountPage,
} from "#/modules/account/testing/render-account-page.tsx";

const decodeChange = Schema.decodeUnknownSync(
  Schema.Struct({ displayName: Schema.String })
);

/**
 * Answers the display name endpoint as the server would. Returns the requests
 * the page sent to it.
 */
const serveDisplayName = (status = 200) =>
  stubApi(({ body }) =>
    status === 200
      ? {
          body: { ...ada, displayName: decodeChange(body).displayName.trim() },
          status,
        }
      : { body: {}, status }
  );

const openDisplayNameForm = async () => {
  await page.getByRole("button", { name: "Edit your display name" }).click();

  return page.getByRole("textbox", { name: "Display name" });
};

/** Opens the display name's form, fills it with `name` and saves. */
const changeDisplayName = async (name: string) => {
  const field = await openDisplayNameForm();
  await field.fill(name);
  await page.getByRole("button", { name: "Save" }).click();
};

describe("the Account page, its Language", () => {
  it("shows the Language switcher, on English", async () => {
    await renderAccountPage();

    await expect
      .element(page.getByRole("heading", { level: 1, name: "Account" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("radio", { name: "English" }))
      .toBeChecked();
  });

  it("shows the User's Handle with its @", async () => {
    await renderAccountPage();

    await expect.element(page.getByText("@ada")).toBeVisible();
  });

  it("speaks French once French is chosen", async () => {
    await renderAccountPage();

    await page.getByRole("radio", { name: "Français" }).click();

    await expect
      .element(page.getByRole("heading", { level: 1, name: "Compte" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("radiogroup", { name: "Langue" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("radio", { name: "Français" }))
      .toBeChecked();
  });
});

/** The row labels of the section titled `title`, in the order shown. */
const rowsOf = (title: string) =>
  page
    .getByRole("region", { exact: true, name: title })
    .getByRole("paragraph")
    .elements()
    .filter((paragraph) =>
      paragraph.matches("[data-slot=field] > div:first-child > p:first-child")
    )
    .map((paragraph) => paragraph.textContent);

/** Each section of the page, by its heading, with its row labels, in the order shown. */
const sections = () =>
  page
    .getByRole("heading", { level: 2 })
    .elements()
    .map((heading) => {
      const title = heading.textContent;

      return { rows: rowsOf(title), title };
    });

describe("the Account page, its sections", () => {
  it("groups the rows in five sections, Sign out and Delete last", async () => {
    await renderAccountPage();

    await expect
      .element(page.getByRole("heading", { level: 2, name: "Profile" }))
      .toBeVisible();
    expect(sections()).toStrictEqual([
      {
        rows: ["Profile picture", "Display name", "Handle", "Email"],
        title: "Profile",
      },
      { rows: ["Language", "Color mode"], title: "Preferences" },
      { rows: ["Install the app", "Send feedback"], title: "App" },
      { rows: ["Download my data"], title: "Privacy & data" },
      { rows: ["Sign out", "Delete my account"], title: "Account" },
    ]);
  });

  it("shows Admin in App to an Admin only", async () => {
    await renderAccountPage({ ...ada, role: "admin" });

    await expect
      .element(page.getByRole("link", { name: "Admin" }))
      .toBeVisible();
    expect(rowsOf("App")).toStrictEqual([
      "Install the app",
      "Send feedback",
      "Admin",
    ]);
  });

  it("titles the new sections in French", async () => {
    await renderAccountPage();

    await page.getByRole("radio", { name: "Français" }).click();

    await expect
      .element(
        page.getByRole("heading", {
          level: 2,
          name: "Confidentialité et données",
        })
      )
      .toBeVisible();
    await expect
      .element(page.getByRole("heading", { level: 2, name: "Compte" }))
      .toBeVisible();
  });
});

describe("the Account page, its version", () => {
  it("ends with the deploy's version, linking to its release", async () => {
    onTestFinished(() => {
      globalThis.__APP_VERSION__ = undefined;
      globalThis.__APP_COMMIT__ = undefined;
    });
    globalThis.__APP_VERSION__ = "0.4.0";
    globalThis.__APP_COMMIT__ = "3a94b2e0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6";

    await renderAccountPage();

    const version = page.getByRole("link", { name: "0.4.0" });

    await expect.element(version).toBeVisible();
    // The last thing on the page, under Delete my account.
    expect(
      version
        .element()
        .compareDocumentPosition(page.getByText("Delete my account").element())
    ).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it("links the Legal notice and the Privacy policy next to it", async () => {
    onTestFinished(() => {
      globalThis.__APP_VERSION__ = undefined;
    });
    globalThis.__APP_VERSION__ = "0.4.0";

    await renderAccountPage();

    const legal = page.getByRole("navigation", { name: "Legal" });

    await expect
      .element(legal.getByRole("link", { name: "Legal notice" }))
      .toHaveAttribute("href", "/legal");
    await expect
      .element(legal.getByRole("link", { name: "Privacy" }))
      .toHaveAttribute("href", "/privacy");
    // At the bottom with the version, under Delete my account.
    expect(
      legal
        .element()
        .compareDocumentPosition(page.getByText("Delete my account").element())
    ).toBe(Node.DOCUMENT_POSITION_PRECEDING);
    expect(
      legal.element().parentElement?.contains(page.getByText("0.4.0").element())
    ).toBeTruthy();
  });
});

describe("the Account page, its Color mode", () => {
  it("follows the device's Color mode until another is chosen", async () => {
    await renderAccountPage();

    await expect
      .element(page.getByRole("radio", { name: "System" }))
      .toBeChecked();
    expect(document.documentElement.dataset.colorScheme).toBe("system");
  });

  it("draws the page dark once Dark is chosen, and keeps it", async () => {
    await renderAccountPage();

    await page.getByRole("radio", { name: "Dark" }).click();

    await expect
      .element(page.getByRole("radio", { name: "Dark" }))
      .toBeChecked();
    expect(document.documentElement.dataset.colorScheme).toBe("dark");
    expect(getComputedStyle(document.documentElement).colorScheme).toBe("dark");
    await expect(cookieStore.get("color-scheme")).resolves.toMatchObject({
      value: "dark",
    });
  });
});

describe("the Account page, its display name", () => {
  it("saves a new display name, trimmed, and shows it at once", async () => {
    const sent = serveDisplayName();
    await renderAccountPage();

    const field = await openDisplayNameForm();
    await expect.element(field).toHaveValue("Ada Lovelace");
    await field.fill("  Ada King ");
    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(page.getByText("Ada King")).toBeVisible();
    await expect
      .element(page.getByText("Ada Lovelace"))
      .not.toBeInTheDocument();
    expect(bodies(sent)).toStrictEqual([{ displayName: "Ada King" }]);
  });

  it("refuses a blank display name without sending it", async () => {
    const sent = serveDisplayName();
    await renderAccountPage();

    await changeDisplayName("   ");

    await expect
      .element(page.getByText("Enter the name others will see."))
      .toBeVisible();
    expect(sent).toStrictEqual([]);
  });

  it("says so when the server fails to save it", async () => {
    serveDisplayName(500);
    await renderAccountPage();

    await changeDisplayName("Ada King");

    // The visible error, ahead of the form's screen-reader <output>, which says it a frame later.
    await expect
      .element(
        page.getByText("Could not change your display name. Try again.").first()
      )
      .toBeVisible();
  });
});
