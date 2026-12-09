import {
  focusManager,
  onlineManager,
  QueryClient,
} from "@tanstack/react-query";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { cleanup } from "vitest-browser-react";

import { closeLocalCopy, openLocalCopy } from "#/lib/local-database.ts";
import {
  inFrench,
  newDevice,
  renderRoutes,
  stubApi,
  unreachable,
} from "#/lib/test-utils.tsx";
import type { SentRequest } from "#/lib/test-utils.tsx";
import { OfflineBanner } from "#/modules/offline/offline-banner.tsx";
import { MyWishlistsPage } from "#/modules/wishlists/my-wishlists-page.tsx";
import { birthday } from "#/modules/wishlists/test-utils.ts";

const ADA = "0196f0c4-0000-7000-8000-0000000000a1";

interface ApiState {
  failing: boolean;
  name: string;
  reachable: boolean;
}

const stubWishlists = (reads?: SentRequest[]) => {
  const state: ApiState = {
    failing: false,
    name: birthday.name,
    reachable: true,
  };

  stubApi(
    () => {
      if (!state.reachable) {
        return unreachable;
      }

      return state.failing
        ? { status: 503 }
        : { body: [{ ...birthday, name: state.name }], status: 200 };
    },
    { reads }
  );

  return state;
};

const OfflinePage = () => (
  <>
    <OfflineBanner />
    <MyWishlistsPage />
  </>
);

const openTabs: QueryClient[] = [];

const closeTabs = async () => {
  await cleanup();
  await Promise.all(openTabs.splice(0).map(closeLocalCopy));
};

const openMyWishlists = async (device?: string, retry = 3) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry, retryDelay: 0 } },
  });

  openTabs.push(client);
  onTestFinished(closeTabs);

  if (device !== undefined) {
    await openLocalCopy(client, ADA, { name: device });
  }

  await renderRoutes({ "/": OfflinePage }, { client, toasts: true });
};

const birthdayLink = () => page.getByRole("link", { name: /Birthday/u });

const createButton = () =>
  page.getByRole("button", { name: "Create a Wishlist" });

const BANNER = "Offline, showing what you last saw";

const banner = (text = BANNER) =>
  page.getByRole("status").filter({ hasText: new RegExp(`^${text}$`, "u") });

const OFFLINE_REASON = "You are offline: this needs a connection.";

const seenThenOffline = async () => {
  const api = stubWishlists();
  const device = newDevice();

  await openMyWishlists(device);
  await expect.element(birthdayLink()).toBeVisible();
  api.reachable = false;
  await closeTabs();
  await openMyWishlists(device, 0);

  return api;
};

const comeBack = () => {
  onTestFinished(() => {
    focusManager.setFocused(undefined);
  });
  focusManager.setFocused(false);
  focusManager.setFocused(true);
};

describe("My Wishlists, offline", () => {
  it("shows the last Wishlists, says it is offline, and disables creating one", async () => {
    await seenThenOffline();

    await expect.element(banner()).toBeVisible();
    await expect.element(birthdayLink()).toBeVisible();
    await expect.element(createButton()).toBeDisabled();
  });

  it("says why creating a Wishlist is disabled, on hover", async () => {
    await seenThenOffline();
    await expect.element(createButton()).toBeDisabled();

    await createButton().hover({ force: true });

    await expect
      .element(page.getByRole("tooltip"))
      .toHaveTextContent(OFFLINE_REASON);
  });

  it("says why creating a Wishlist is disabled, on tap", async () => {
    await seenThenOffline();
    await expect.element(createButton()).toBeDisabled();

    await createButton().click({ force: true });

    await expect
      .element(page.getByRole("region").getByText(OFFLINE_REASON))
      .toBeVisible();
    expect(page.getByRole("dialog").query()).toBeNull();
  });

  it("says a page never loaded is not available offline", async () => {
    stubApi(() => unreachable);

    await openMyWishlists(newDevice());

    await expect.element(page.getByText("Not available offline")).toBeVisible();
    expect(page.getByText("Could not load your Wishlists.").query()).toBeNull();
  });

  it("loads a page never seen once the server answers a Try again", async () => {
    const api = stubWishlists();
    api.reachable = false;

    await openMyWishlists(newDevice(), 0);
    await expect.element(page.getByText("Not available offline")).toBeVisible();
    api.reachable = true;
    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(birthdayLink()).toBeVisible();
    await expect.element(banner()).not.toBeInTheDocument();
  });

  it("drops the banner and enables writes once the API answers again", async () => {
    const api = await seenThenOffline();
    await expect.element(banner()).toBeVisible();

    api.reachable = true;
    comeBack();

    await expect.element(banner()).not.toBeInTheDocument();
    await expect.element(createButton()).toBeEnabled();
  });

  it("drops the banner once the API answers again, even with an error", async () => {
    const api = await seenThenOffline();
    await expect.element(banner()).toBeVisible();

    api.reachable = true;
    api.failing = true;
    comeBack();

    await expect.element(banner()).not.toBeInTheDocument();
    await expect.element(createButton()).toBeEnabled();
  });

  it("promises nothing offline when the browser keeps no copy", async () => {
    const api = stubWishlists();

    await openMyWishlists();
    await expect.element(birthdayLink()).toBeVisible();
    api.reachable = false;
    comeBack();

    await expect.element(banner("Offline")).toBeVisible();
  });

  it("says it in French", async () => {
    inFrench();

    await seenThenOffline();

    await expect
      .element(banner("Hors ligne, vous voyez ce que vous avez vu en dernier"))
      .toBeVisible();
  });
});

describe("My Wishlists, kept fresh", () => {
  const SECONDS = 1000;

  const renderFresh = async () => {
    const reads: SentRequest[] = [];
    const api = stubWishlists(reads);

    const client = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0, staleTime: 30 * SECONDS } },
    });

    await renderRoutes({ "/": OfflinePage }, { client });
    await expect.element(birthdayLink()).toBeVisible();
    api.name = "Christmas";

    return reads;
  };

  it("reads the Wishlists again in the foreground once they are over 30 seconds old, not before", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const reads = await renderFresh();
    const loadedAt = Date.now();

    vi.setSystemTime(loadedAt + 20 * SECONDS);
    comeBack();
    vi.setSystemTime(loadedAt + 31 * SECONDS);
    comeBack();

    await expect
      .element(page.getByRole("link", { name: /Christmas/u }))
      .toBeVisible();
    expect(reads).toHaveLength(2);
  });

  it("reads the Wishlists again when the network returns", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
      onlineManager.setOnline(true);
    });
    await renderFresh();

    vi.setSystemTime(Date.now() + 31 * SECONDS);
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);

    await expect
      .element(page.getByRole("link", { name: /Christmas/u }))
      .toBeVisible();
  });
});
