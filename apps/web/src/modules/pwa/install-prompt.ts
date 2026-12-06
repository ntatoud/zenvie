import { useSyncExternalStore } from "react";

/**
 * Chromium's install prompt, which only it fires. The event can come before
 * React hydrates, so `CATCH_INSTALL_PROMPT` runs in the document's head and
 * keeps it on `window` until the User asks to install.
 */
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

/** The inline script of the root route: it keeps the prompt for later, and forgets it once the app is installed. */
export const CATCH_INSTALL_PROMPT = `addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__installPrompt = e; dispatchEvent(new Event("${CHANGE}")); });
addEventListener("appinstalled", () => { window.__installPrompt = null; dispatchEvent(new Event("${CHANGE}")); });`;

/**
 * `prompt` opens the browser's own dialog (`installApp`); `ios`, `safari`,
 * `edge`, `chrome` and `manual` point at a menu. Chromium stops offering its
 * dialog once the app was installed, even after removal, until a reload.
 */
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
  // Safari on iOS says so only here.
  ("standalone" in navigator && navigator.standalone === true);

// An iPad says it is a Mac, but a Mac has no touch screen.
const isIos = (): boolean =>
  /iPad|iPhone|iPod/u.test(navigator.userAgent) ||
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

// Edge and Chrome both say `Chrome/`; Chrome and Safari both say `Safari/`.
const browserMethod = (): InstallMethod => {
  const { userAgent } = navigator;

  if (isIos()) {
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

const installMethod = (): InstallMethod => {
  if (isStandalone()) {
    return "installed";
  }

  if ((globalThis.__installPrompt ?? null) !== null) {
    return "prompt";
  }

  return browserMethod();
};

const subscribe = (onChange: () => void) => {
  globalThis.addEventListener(CHANGE, onChange);

  return () => {
    globalThis.removeEventListener(CHANGE, onChange);
  };
};

export const useInstallMethod = (): InstallMethod =>
  useSyncExternalStore(subscribe, installMethod, () => "unknown");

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
