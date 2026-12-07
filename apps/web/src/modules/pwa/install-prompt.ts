import { useSyncExternalStore } from "react";

/** Chromium's install prompt, kept on `window` by `CATCH_INSTALL_PROMPT` as it can fire before hydration. */
interface BeforeInstallPromptEvent extends Event {
  readonly prompt: () => Promise<{
    readonly outcome: "accepted" | "dismissed";
  }>;
}

declare global {
  // oxlint-disable-next-line no-var -- a global is declared with `var`.
  var __installPrompt: BeforeInstallPromptEvent | null | undefined;
}

const CHANGE = "installpromptchange";

/** The root route's inline script: keeps the prompt, forgets it once installed. */
export const CATCH_INSTALL_PROMPT = `addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__installPrompt = e; dispatchEvent(new Event("${CHANGE}")); });
addEventListener("appinstalled", () => { window.__installPrompt = null; dispatchEvent(new Event("${CHANGE}")); });`;

/** Whether the app runs as the installed app, not in a browser tab. */
export const isStandalone = () =>
  globalThis.matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && navigator.standalone === true);

/** What the install method depends on: the browser as it is now, or as a test sets it. */
export interface Browser {
  readonly maxTouchPoints: number;
  readonly standalone: boolean;
  readonly userAgent: string;
}

export const currentBrowser = () =>
  ({
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: isStandalone(),
    userAgent: navigator.userAgent,
  }) satisfies Browser;

const isIos = ({ maxTouchPoints, userAgent }: Browser) =>
  /iPad|iPhone|iPod/u.test(userAgent) ||
  (userAgent.includes("Macintosh") && maxTouchPoints > 1);

const browserMethod = (browser: Browser) => {
  const { userAgent } = browser;

  if (isIos(browser)) {
    return "ios";
  }

  if (userAgent.includes("Edg/")) {
    return "edge";
  }

  if (userAgent.includes("Chrome/")) {
    return "chrome";
  }

  if (userAgent.includes("Macintosh") && userAgent.includes("Safari/")) {
    return "safari";
  }

  return "manual";
};

const installMethod = (browser: Browser) => {
  if (browser.standalone) {
    return "installed";
  }

  if ((globalThis.__installPrompt ?? null) !== null) {
    return "prompt";
  }

  return browserMethod(browser);
};

const subscribe = (onChange: () => void) => {
  globalThis.addEventListener(CHANGE, onChange);

  return () => {
    globalThis.removeEventListener(CHANGE, onChange);
  };
};

export const useInstallMethod = (browser: () => Browser = currentBrowser) =>
  useSyncExternalStore(
    subscribe,
    () => installMethod(browser()),
    () => "unknown" as const
  );

/** Opens the browser's install dialog; it can open only once. */
export const installApp = async () => {
  const installPrompt = globalThis.__installPrompt ?? null;

  if (installPrompt === null) {
    return;
  }

  globalThis.__installPrompt = null;
  globalThis.dispatchEvent(new Event(CHANGE));
  await installPrompt.prompt();
};
