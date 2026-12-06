import type { ParsedLocation } from "@tanstack/react-router";

import {
  ACCOUNT_TAB,
  NOTIFICATIONS_TAB,
  PAGE_TABS,
} from "#/modules/app/tabs.ts";

/**
 * A view transition type `src/styles.css` animates: `next` and `previous` move
 * between tabs the way the tab bar reads, `open` raises a page under the
 * current one like a sheet and `close` drops it, `fade` is every other move.
 */
type NavigationMove = "close" | "fade" | "next" | "open" | "previous";

// In the order of the phone's tab bar (`tab-bar.tsx`).
const TABS = [...PAGE_TABS, NOTIFICATIONS_TAB, ACCOUNT_TAB];

/** The tabs' pages in their order in the navigation, Notifications then Account last. */
const TAB_PATHS: readonly string[] = TABS.map((tab) => tab.to);

/** Where the pages under `pathname` live: under a tab's `under`, else under the page itself. */
const pagesUnder = (pathname: string): string =>
  TABS.find((tab) => tab.to === pathname)?.under ?? pathname;

const isUnder = (pathname: string, parent: string) => {
  const prefix = pagesUnder(parent);

  return prefix !== "/" && pathname.startsWith(`${prefix}/`);
};

/**
 * The move from one page to another, or `undefined` when the page stays (only
 * its search or hash changed) or nothing was on screen before.
 */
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

/**
 * Whether the browser animated the last navigation itself: a swipe back on a
 * phone already slid the page, so a second animation would play it twice.
 */
let browserAnimated = false;

// The Navigation API: a browser without it never says, and animates twice.
if (typeof window !== "undefined" && "navigation" in window) {
  window.navigation.addEventListener("navigate", (event) => {
    browserAnimated = event.hasUAVisualTransition;
  });
}

/**
 * The router's `defaultViewTransition`. Its type is the router's
 * `ViewTransitionOptions`, which the package does not export, and deriving it
 * from `NavigateOptions` loops through the router's registration.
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
