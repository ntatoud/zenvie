import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { SnowfallLayer } from "#/modules/easter-egg/christmas/snowfall-layer.tsx";
import { WinterScenery } from "#/modules/easter-egg/christmas/winter-scenery.tsx";

const renderWinter = async (christmas: boolean) => {
  const rootRoute = createRootRoute({
    beforeLoad: () => ({ featureFlags: { "christmas-theme": christmas } }),
    component: () => (
      <div data-testid="page">
        <WinterScenery bank />
        <SnowfallLayer />
      </div>
    ),
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute,
  });

  await render(<RouterProvider router={router} />);

  return page.getByTestId("page");
};

describe("the snow of the Christmas theme", () => {
  it("loads, then draws its canvases and its bank, while the flag is on", async () => {
    const snowy = await renderWinter(true);

    // The steady snow behind the page, the falls in front of it, and the bank.
    await expect
      .poll(() => snowy.element().querySelectorAll("canvas").length)
      .toBe(2);
    expect(snowy.element().querySelectorAll("svg")).toHaveLength(1);
  });

  it("renders nothing while the flag is off", async () => {
    const plain = await renderWinter(false);

    await expect.element(plain).toBeInTheDocument();
    expect(plain.element().childElementCount).toBe(0);
  });
});
