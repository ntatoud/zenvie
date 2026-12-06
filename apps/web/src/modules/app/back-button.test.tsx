import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes } from "#/lib/test-utils.tsx";
import { BackButton } from "#/modules/app/back-button.tsx";

// Pages of the app, for typed links: Reserved, where the User comes from; Friends, above Circles, which holds the button.
const renderAt = async (at: string) =>
  await renderRoutes(
    {
      "/friends": () => <h1>Above</h1>,
      "/friends/circles": () => (
        <BackButton label="Back to Friends" to="/friends" />
      ),
      "/legal": () => (
        <BackButton label="Back to Friends" to="/friends" withText />
      ),
      "/reserved": () => <h1>Elsewhere</h1>,
    },
    { at }
  );

describe(BackButton, () => {
  it("links to the page above, named for it", async () => {
    await renderAt("/friends/circles");

    await expect
      .element(page.getByRole("link", { name: "Back to Friends" }))
      .toHaveAttribute("href", "/friends");
  });

  it("opens the page above when there is no page to go back to", async () => {
    await renderAt("/friends/circles");

    await page.getByRole("link", { name: "Back to Friends" }).click();

    await expect
      .element(page.getByRole("heading", { name: "Above" }))
      .toBeVisible();
  });

  it("goes back to the page the User came from, wherever it is, named only Back", async () => {
    const router = await renderAt("/reserved");
    await router.navigate({ to: "/friends/circles" });

    await page.getByRole("link", { exact: true, name: "Back" }).click();

    await expect
      .element(page.getByRole("heading", { name: "Elsewhere" }))
      .toBeVisible();
  });

  it("with its text, keeps saying its label going back, so it never flashes", async () => {
    const router = await renderAt("/reserved");
    await router.navigate({ to: "/legal" });

    const back = page.getByRole("link", { name: "Back to Friends" });

    await expect.element(back).toHaveTextContent("Back to Friends");
    await back.click();

    await expect
      .element(page.getByRole("heading", { name: "Elsewhere" }))
      .toBeVisible();
  });
});
