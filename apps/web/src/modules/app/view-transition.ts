import type { ParsedLocation } from "@tanstack/react-router";

import {
  ACCOUNT_TAB,
  NOTIFICATIONS_TAB,
  PAGE_TABS,
} from "#/modules/app/tabs.ts";

const TABS = [...PAGE_TABS, NOTIFICATIONS_TAB, ACCOUNT_TAB];

const TAB_PATHS: readonly string[] = TABS.map((tab) => tab.to);

const pagesUnder = (pathname: string) =>
  TABS.find((tab) => tab.to === pathname)?.under ?? pathname;

const isUnder = (pathname: string, parent: string) => {
  const prefix = pagesUnder(parent);

  return prefix !== "/" && pathname.startsWith(`${prefix}/`);
};

const moveBetween = (from: string, to: string) => {
  const fromTab = TAB_PATHS.indexOf(from);
  const toTab = TAB_PATHS.indexOf(to);

  if (fromTab !== -1 && toTab !== -1) {
    return toTab > fromTab ? "next" : "previous";
  }

  if (isUnder(to, from)) {
    return "open";
  }

  if (isUnder(from, to)) {
    return "close";
  }

  return "fade";
};

export const navigationMove = (
  from: Pick<ParsedLocation, "pathname"> | undefined,
  to: Pick<ParsedLocation, "pathname">
) =>
  from === undefined || from.pathname === to.pathname
    ? undefined
    : moveBetween(from.pathname, to.pathname);

let browserAnimated = false;

if (typeof window !== "undefined" && "navigation" in window) {
  window.navigation.addEventListener("navigate", (event) => {
    browserAnimated = event.hasUAVisualTransition;
  });
}

let tappedThrough: Element | null = null;

// WARNING: while a view transition runs, every pointer event targets <html>.
const tapThroughTransitions = () => {
  addEventListener(
    "pointerdown",
    (event) => {
      const running = document.activeViewTransition;

      if (!running) {
        tappedThrough = null;

        return;
      }

      running.skipTransition();
      tappedThrough = document.elementFromPoint(event.clientX, event.clientY);
    },
    { capture: true }
  );

  addEventListener(
    "click",
    (event) => {
      const target = tappedThrough;
      tappedThrough = null;

      if (
        target instanceof HTMLElement &&
        event.target === document.documentElement
      ) {
        target.click();
      }
    },
    { capture: true }
  );
};

if (typeof window !== "undefined") {
  tapThroughTransitions();
}

/**
 * The router's `defaultViewTransition`, typed by hand: the router does not
 * export `ViewTransitionOptions`.
 */
export const viewTransition = {
  types: ({
    fromLocation,
    toLocation,
  }: {
    readonly fromLocation?: ParsedLocation;
    readonly toLocation: ParsedLocation;
  }) => {
    const move = browserAnimated
      ? undefined
      : navigationMove(fromLocation, toLocation);

    return move === undefined ? false : [move];
  },
};
