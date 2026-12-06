import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { StrictMode } from "react";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { TourPage } from "#/modules/tour/tour-page.tsx";

const SLIDE_TITLES = [
  "A Wishlist for every occasion",
  "Friends, and who sees what",
  "Surprises stay surprises",
  "Secret Wishes",
] as const;

/** Where the Tour goes on to: an Invite link, with a search to keep. */
const INVITE = "/invite/abc?from=tour";

const renderTour = async () => {
  const rootRoute = createRootRoute();

  const welcome = createRoute({
    component: () => <TourPage redirect={INVITE} />,
    getParentRoute: () => rootRoute,
    path: "/welcome",
  });

  const invite = createRoute({
    component: () => <p>Invite page</p>,
    getParentRoute: () => rootRoute,
    path: "/invite/$token",
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/welcome"] }),
    routeTree: rootRoute.addChildren([welcome, invite]),
  });

  await render(
    <StrictMode>
      {/* The scenes are the app's own cards, which hold their mutations. */}
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>
  );

  return router;
};

const clickNext = async () => {
  await page.getByRole("button", { name: "Next" }).click();
};

const expectSlide = async (index: number) => {
  await expect
    .element(page.getByRole("heading", { name: SLIDE_TITLES[index] }))
    .toBeVisible();
  await expect
    .element(page.getByText(`${index + 1} of ${SLIDE_TITLES.length}`))
    .toBeVisible();
  await expect
    .element(page.getByRole("button", { name: "Skip" }))
    .toBeVisible();
};

/** A slide before the last: Next, and no Done. */
const expectSlideBeforeLast = async (index: number) => {
  await expectSlide(index);
  await expect
    .element(page.getByRole("button", { name: "Done" }))
    .not.toBeInTheDocument();
};

describe("the Tour", () => {
  it("walks through four slides, Skip on each, Done on the last only", async () => {
    await renderTour();

    await expectSlideBeforeLast(0);
    await clickNext();
    await expectSlideBeforeLast(1);
    await clickNext();
    await expectSlideBeforeLast(2);
    await clickNext();
    await expectSlide(3);

    await expect
      .element(page.getByRole("button", { name: "Next" }))
      .not.toBeInTheDocument();
  });

  it("lands on redirect with Done", async () => {
    const router = await renderTour();

    await clickNext();
    await clickNext();
    await clickNext();
    await page.getByRole("button", { name: "Done" }).click();

    await expect.element(page.getByText("Invite page")).toBeVisible();
    expect(router.state.location.href).toBe(INVITE);
  });

  it("lands on redirect with Skip, from the first slide", async () => {
    const router = await renderTour();

    await page.getByRole("button", { name: "Skip" }).click();

    await expect.element(page.getByText("Invite page")).toBeVisible();
    expect(router.state.location.href).toBe(INVITE);
  });

  it("lands on redirect with Skip, from a slide further on", async () => {
    const router = await renderTour();

    await clickNext();
    await clickNext();
    await expectSlide(2);
    await page.getByRole("button", { name: "Skip" }).click();

    await expect.element(page.getByText("Invite page")).toBeVisible();
    expect(router.state.location.href).toBe(INVITE);
  });

  it("leaves no way back to the Tour once left", async () => {
    const router = await renderTour();

    await page.getByRole("button", { name: "Skip" }).click();
    await expect.element(page.getByText("Invite page")).toBeVisible();

    expect(router.history).toHaveLength(1);
  });
});
