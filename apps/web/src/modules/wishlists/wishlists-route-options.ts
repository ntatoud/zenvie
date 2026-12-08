import type { QueryClient } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { wishlistsCollection } from "#/modules/wishlists/wishlists-collection.ts";

/**
 * The loader starts the Wishlists collection reading without awaiting it, so
 * hovering or touching the tab reads ahead (ADR 0009, on the collection since
 * ADR 0019). The page renders in the browser only: collections hold no server
 * copy.
 */
export const wishlistsRouteOptions = {
  head: () => ({ meta: [{ title: pageTitle(m.wishlists_page_title()) }] }),
  loader: ({
    context,
  }: {
    readonly context: { readonly queryClient: QueryClient };
  }) => {
    if (import.meta.env.SSR) {
      return;
    }

    wishlistsCollection(context.queryClient).preload().catch(reportError);
  },
} as const;
