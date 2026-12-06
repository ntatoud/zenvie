import type { ParsedLocation } from "@tanstack/react-router";

import {
  ACCOUNT_TAB,
  NOTIFICATIONS_TAB,
  PAGE_TABS,
} from "#/modules/app/tabs.ts";

/** A view transition type `src/styles.css` animates. */
type NavigationMove = "close" | "fade" | "next" | "open" | "previous";

const TABS = [...PAGE_TABS, NOTIFICATIONS_TAB, ACCOUNT_TAB];

const TAB_PATHS: readonly string[] = TABS.map((tab) => tab.to);

const pagesUnder = (pathname: string): string =>
  TABS.find((tab) => tab.to === pathname)?.under ?? pathname;

const isUnder = (pathname: string, parent: string) => {
  const prefix = pagesUnder(parent);

  return prefix !== "/" && pathname.startsWith(`${prefix}/`);
};

/** `undefined` when the page stays (only its search or hash changed) or nothing was on screen. */
export const navigationMove = (
  from: Pick<ParsedLocation, "pathname"> | undefined,
  to: Pick<ParsedLocation, "pathname">
): NavigationMove | undefined => {
  if (from === undefined || from.pathname === to.pathname) {
    return undefined;
  }

  const fromTab = TAB_PATHS.indexOf(from.pathname);
  const toTab = TAB_PATHS.indexOf(to.pathname);

  if (fromTab !== -1 && toTab !== -1) {
    return toTab > fromTab ? "next" : "previous";
  }

  if (isUnder(to.pathname, from.pathname)) {
    return "open";
  }

  if (isUnder(from.pathname, to.pathname)) {
    return "close";
  }

  return "fade";
};

/** A swipe back already slid the page: a second animation would play twice. */
let browserAnimated = false;

if (typeof window !== "undefined" && "navigation" in window) {
  window.navigation.addEventListener("navigate", (event) => {
    browserAnimated = event.hasUAVisualTransition;
  });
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
  }): [NavigationMove] | false => {
    const move = browserAnimated
      ? undefined
      : navigationMove(fromLocation, toLocation);

    return move === undefined ? false : [move];
  },
};
