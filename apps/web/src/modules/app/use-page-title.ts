import { useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";

import { headTitle, pageTitle } from "#/modules/app/page-title.ts";

/**
 * Titles the tab with data the page reads in the browser, once it arrives.
 * Until `title` is defined the tab keeps the title of the route's `head`; a
 * title the server can build goes there instead, where link previews read it.
 */
export const usePageTitle = (
  title: string | undefined,
  ...parents: readonly string[]
) => {
  const router = useRouter();

  const routeTitle = useRouterState({
    select: (state) => headTitle(state.matches),
  });

  const text = title === undefined ? undefined : pageTitle(title, ...parents);

  useEffect(() => {
    const tabTitle = text ?? routeTitle;

    if (tabTitle !== undefined) {
      document.title = tabTitle;
    }

    return () => {
      const current = headTitle(router.state.matches);

      if (current !== undefined) {
        document.title = current;
      }
    };
  }, [router, routeTitle, text]);
};
