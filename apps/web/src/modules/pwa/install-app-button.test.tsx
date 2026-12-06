import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { InstallAppButton } from "#/modules/pwa/install-app-button.tsx";

/** A `beforeinstallprompt` as the head's script keeps it. */
const offerInstallPrompt = () => {
  const prompt = vi
    .fn<() => Promise<{ outcome: "accepted" }>>()
    .mockResolvedValue({ outcome: "accepted" });

  globalThis.__installPrompt = Object.assign(new Event("beforeinstallprompt"), {
    prompt,
  });
  globalThis.dispatchEvent(new Event("installpromptchange"));

  return prompt;
};

const renderInstallAppButton = async () => {
  onTestFinished(() => {
    globalThis.__installPrompt = null;
    vi.restoreAllMocks();
  });

  await render(<InstallAppButton />);
};

const pressInstallAppButton = async () => {
  await renderInstallAppButton();

  await page.getByRole("button", { name: "Install the app" }).click();
};

describe("InstallAppButton, in the browser", () => {
  it("opens the browser's install dialog when the browser offers one", async () => {
    const prompt = offerInstallPrompt();
    await pressInstallAppButton();

    expect(prompt).toHaveBeenCalledOnce();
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
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"
    );
    await pressInstallAppButton();

    await expect
      .element(page.getByText("tap the Share button", { exact: false }))
      .toBeVisible();
  });

  it("shows the Dock on Safari for Mac", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"
    );
    await pressInstallAppButton();

    await expect
      .element(page.getByText("Add to Dock", { exact: false }))
      .toBeVisible();
  });

  it("is hidden in the installed app", async () => {
    const matchMedia = globalThis.matchMedia.bind(globalThis);
    // `all` always matches: the page runs as the installed app.
    vi.spyOn(globalThis, "matchMedia").mockImplementation((query) =>
      matchMedia(query === "(display-mode: standalone)" ? "all" : query)
    );
    await renderInstallAppButton();

    await expect
      .element(page.getByRole("button", { name: "Install the app" }))
      .not.toBeInTheDocument();
  });
});
