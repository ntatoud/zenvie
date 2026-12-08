import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import {
  ACCOUNT_TAB,
  NOTIFICATIONS_TAB,
  PAGE_TABS,
} from "#/modules/app/tabs.ts";

const TAB_PATHS = [...PAGE_TABS, NOTIFICATIONS_TAB, ACCOUNT_TAB].map(
  (tab) => tab.to
);

const IDLE_FALLBACK_MS = 1000;

const whenIdle = (run: () => void) => {
  if ("requestIdleCallback" in globalThis) {
    const id = requestIdleCallback(run);

    return () => {
      cancelIdleCallback(id);
    };
  }

  const id = setTimeout(run, IDLE_FALLBACK_MS);

  return () => {
    clearTimeout(id);
  };
};

/**
 * Downloads every tab's code once the app is idle. A navigation waits for its
 * route's code, never for its data: preloaded, a first tap on a tab shows its
 * page at once, in its loading state until the data arrives.
 */
export const usePreloadTabs = () => {
  const router = useRouter();

  useEffect(
    () =>
      whenIdle(() => {
        for (const path of TAB_PATHS) {
          const [matchedRoutes] = router.getMatchedRoutes(path);

          for (const route of matchedRoutes) {
            router.loadRouteChunk(route)?.catch(reportError);
          }
        }
      }),
    [router]
  );
};
