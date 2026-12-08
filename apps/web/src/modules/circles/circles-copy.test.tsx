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

const ADA = "0196f0c4-0000-7000-8000-0000000000a1";

const family = {
  createdAt: "2026-12-01T10:00:00.000Z",
  friendCount: 2,
  id: "0196f0c4-0000-7000-8000-00000000fa01",
  name: "Family",
};

const openTabs: QueryClient[] = [];

const closeTabs = async () => {
  await cleanup();
  await Promise.all(openTabs.splice(0).map(closeLocalCopy));
};

const openCircles = async (device: string) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });

  openTabs.push(client);
  onTestFinished(closeTabs);
  await openLocalCopy(client, ADA, { name: device });

  await renderRoutes({ "/": CirclesPage }, { client });
};

const actions = () => page.getByRole("button", { name: "Actions for Family" });

describe("the Circles kept on the device", () => {
  it.each(["waits", "is down"])(
    "can be acted on while the server %s",
    async (server) => {
      const { held } = holdAnswers();
      let answering = true;
      stubApi(async () => {
        if (!answering && server === "waits") {
          await held;
        }

        return answering || server === "waits"
          ? { body: [family], status: 200 }
          : { status: 503 };
      });
      const device = newDevice();

      await openCircles(device);
      await expect.element(actions()).toBeEnabled();
      answering = false;
      await closeTabs();
      await openCircles(device);

      await expect.element(actions()).toBeEnabled();
    }
  );
});
