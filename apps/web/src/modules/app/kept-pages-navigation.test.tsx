import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { cleanup } from "vitest-browser-react";

import { closeLocalCopy, openLocalCopy } from "#/lib/local-database.ts";
import {
  holdAnswers,
  newDevice,
  renderRoutes,
  stubApi,
} from "#/lib/test-utils.tsx";
import { CirclesPage } from "#/modules/circles/circles-page.tsx";
import { FriendsPage } from "#/modules/friends/friends-page.tsx";
import { MyWishlistsPage } from "#/modules/wishlists/my-wishlists-page.tsx";
import { birthday } from "#/modules/wishlists/test-utils.ts";

const ADA = "0196f0c4-0000-7000-8000-0000000000a1";

const family = {
  createdAt: "2026-12-01T10:00:00.000Z",
  friendCount: 2,
  id: "0196f0c4-0000-7000-8000-00000000fa01",
  name: "Family",
};

const alice = {
  displayName: "Alice",
  friendsSince: "2026-11-30T10:00:00.000Z",
  handle: "alice",
  id: "0196f0c4-0000-7000-8000-0000000a11ce",
  pictureUrl: null,
};

const answerOf = (path: string, empty: boolean) => {
  if (path === "/api/wishlists") {
    return [birthday];
  }

  if (path === "/api/friend-requests") {
    return { received: [], sent: [] };
  }

  if (empty) {
    return [];
  }

  return path === "/api/friends" ? [alice] : [family];
};

const openTabs: QueryClient[] = [];

const closeTabs = async () => {
  await cleanup();
  await Promise.all(openTabs.splice(0).map(closeLocalCopy));
};

const open = async (device: string, at: string) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });

  openTabs.push(client);
  onTestFinished(closeTabs);
  await openLocalCopy(client, ADA, { name: device });

  return await renderRoutes(
    {
      "/": MyWishlistsPage,
      "/friends": FriendsPage,
      "/friends/circles": CirclesPage,
    },
    { at, client }
  );
};

const myWishlists = () => page.getByRole("link", { name: /Birthday/u });

describe("a page kept on the device, reached from another one", () => {
  it.each([
    [
      "/friends",
      "its Friends",
      false,
      () => page.getByRole("link", { name: /Alice/u }),
    ],
    ["/friends", "no Friend", true, () => page.getByText("No Friends yet")],
    [
      "/friends/circles",
      "its Circles",
      false,
      () => page.getByRole("button", { name: "Actions for Family" }),
    ],
    [
      "/friends/circles",
      "no Circle",
      true,
      () => page.getByText("No Circle yet"),
    ],
  ] as const)(
    "shows %s with %s at once while the server waits",
    async (to, _kept, empty, shown) => {
      const { held } = holdAnswers();
      let answering = true;
      stubApi(async ({ path }) => {
        if (!answering) {
          await held;
        }

        return { body: answerOf(path, empty), status: 200 };
      });
      const device = newDevice();

      await open(device, to);
      await expect.element(shown()).toBeVisible();
      await closeTabs();
      await open(device, "/");
      await expect.element(myWishlists()).toBeVisible();
      answering = false;
      await closeTabs();
      const router = await open(device, "/");
      await expect.element(myWishlists()).toBeVisible();

      await router.navigate({ to });

      await expect.element(shown()).toBeVisible();
    }
  );
});
