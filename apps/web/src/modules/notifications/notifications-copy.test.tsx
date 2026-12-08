import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { cleanup } from "vitest-browser-react";

import { closeLocalCopy, openLocalCopy } from "#/lib/local-database.ts";
import { newDevice, renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import { NotificationsPage } from "#/modules/notifications/notifications-page.tsx";

const ADA = "0196f0c4-0000-7000-8000-0000000000a1";

const alice = {
  friend: {
    displayName: "Alice",
    handle: "alice",
    id: "0196f0c4-0000-7000-8000-0000000000c3",
    pictureUrl: null,
  },
  id: "0196f0c4-0000-7000-9000-0000000000d4",
  kind: "new-friend",
  read: false,
  updatedAt: new Date(),
};

const openTabs: QueryClient[] = [];

const closeTabs = async () => {
  await cleanup();
  await Promise.all(openTabs.splice(0).map(closeLocalCopy));
};

const openNotifications = async (device: string) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });

  openTabs.push(client);
  onTestFinished(closeTabs);

  await openLocalCopy(client, ADA, { name: device });

  await renderRoutes(
    {
      "/notifications": NotificationsPage,
    },
    { at: "/notifications", client }
  );
};

describe("my Notifications on the device", () => {
  it("open as last seen with the API down", async () => {
    const api = { down: false };
    stubApi(() =>
      api.down ? { status: 503 } : { body: [alice], status: 200 }
    );
    const device = newDevice();
    await openNotifications(device);
    await expect.element(page.getByText("Unread")).toBeInTheDocument();
    await closeTabs();
    api.down = true;

    await openNotifications(device);

    await expect
      .element(page.getByRole("link", { name: /@alice/u }))
      .toBeVisible();
  });
});
