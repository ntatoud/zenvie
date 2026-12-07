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

/** `prompt` opens the browser's dialog (`installApp`); the others point at a menu. */
type InstallMethod =
  | "installed"
  | "prompt"
  | "ios"
  | "safari"
  | "edge"
  | "chrome"
  | "manual"
  | "unknown";

/** Whether the app runs as the installed app, not in a browser tab. */
export const isStandalone = (): boolean =>
  globalThis.matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && navigator.standalone === true);

/** What the install method depends on: the browser as it is now, or as a test sets it. */
export interface Browser {
  readonly maxTouchPoints: number;
  readonly standalone: boolean;
  readonly userAgent: string;
}

export const currentBrowser = (): Browser => ({
  maxTouchPoints: navigator.maxTouchPoints,
  standalone: isStandalone(),
  userAgent: navigator.userAgent,
});

// An iPad says it is a Mac, but a Mac has no touch screen.
const isIos = ({ maxTouchPoints, userAgent }: Browser): boolean =>
  /iPad|iPhone|iPod/u.test(userAgent) ||
  (userAgent.includes("Macintosh") && maxTouchPoints > 1);

// Edge and Chrome both say `Chrome/`; Chrome and Safari both say `Safari/`.
const browserMethod = (browser: Browser): InstallMethod => {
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

const installMethod = (browser: Browser): InstallMethod => {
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

export const useInstallMethod = (
  browser: () => Browser = currentBrowser
): InstallMethod =>
  useSyncExternalStore(
    subscribe,
    () => installMethod(browser()),
    () => "unknown"
  );

/** Opens the browser's install dialog; it can open only once. */
export const installApp = async (): Promise<void> => {
  const installPrompt = globalThis.__installPrompt ?? null;

  if (installPrompt === null) {
    return;
  }

  globalThis.__installPrompt = null;
  globalThis.dispatchEvent(new Event(CHANGE));
  await installPrompt.prompt();
};
