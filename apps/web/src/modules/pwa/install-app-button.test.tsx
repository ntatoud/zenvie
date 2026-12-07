import { Deferred, Effect } from "effect";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { InstallAppButton } from "#/modules/pwa/install-app-button.tsx";
import { currentBrowser } from "#/modules/pwa/install-prompt.ts";
import type { Browser } from "#/modules/pwa/install-prompt.ts";

/** A `beforeinstallprompt` as the head's script keeps it. */
const offerInstallPrompt = () => {
  const prompted = Effect.runSync(Deferred.make<undefined>());

  globalThis.__installPrompt = Object.assign(new Event("beforeinstallprompt"), {
    prompt: async () => {
      Effect.runSync(Deferred.succeed(prompted, undefined));

      return await Promise.resolve({ outcome: "accepted" as const });
    },
  });
  globalThis.dispatchEvent(new Event("installpromptchange"));

  return async () => {
    await Effect.runPromise(Deferred.await(prompted));
  };
};

/** The test browser, a desktop Chromium in a tab, unless `browser` says another. */
const renderInstallAppButton = async (browser?: () => Browser) => {
  onTestFinished(() => {
    globalThis.__installPrompt = null;
  });

  await render(<InstallAppButton browser={browser} />);
};

const pressInstallAppButton = async (browser?: () => Browser) => {
  await renderInstallAppButton(browser);

  await page.getByRole("button", { name: "Install the app" }).click();
};

describe("InstallAppButton, in the browser", () => {
  it("opens the browser's install dialog when the browser offers one", async () => {
    const prompted = offerInstallPrompt();
    await pressInstallAppButton();

    await expect(prompted()).resolves.toBeUndefined();
  });

  it("shows Chrome's menu when Chrome offers no dialog, as after the app was removed", async () => {
    await pressInstallAppButton();

    await expect
      .element(page.getByText("Cast, save and share", { exact: false }))
      .toBeVisible();
  });
});

describe("InstallAppButton, beyond Chrome", () => {
  it("shows Safari's steps on an iPhone", async () => {
    await pressInstallAppButton(() => ({
      ...currentBrowser(),
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
    }));

    await expect
      .element(page.getByText("tap the Share button", { exact: false }))
      .toBeVisible();
  });

  it("shows the Dock on Safari for Mac", async () => {
    await pressInstallAppButton(() => ({
      ...currentBrowser(),
      maxTouchPoints: 0,
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
    }));

    await expect
      .element(page.getByText("Add to Dock", { exact: false }))
      .toBeVisible();
  });

  it("is hidden in the installed app", async () => {
    await renderInstallAppButton(() => ({
      ...currentBrowser(),
      standalone: true,
    }));

    await expect
      .element(page.getByRole("button", { name: "Install the app" }))
      .not.toBeInTheDocument();
  });
});
