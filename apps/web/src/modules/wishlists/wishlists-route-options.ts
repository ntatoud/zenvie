import type { QueryClient } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { prefetchInBrowser } from "#/lib/prefetch-in-browser.ts";
import { pageTitle } from "#/modules/app/page-title.ts";

export const wishlistsRouteOptions = {
  head: () => ({ meta: [{ title: pageTitle(m.wishlists_page_title()) }] }),
  loader: ({
    context,
  }: {
    readonly context: { readonly queryClient: QueryClient };
  }) => {
    prefetchInBrowser(context.queryClient, api.wishlists.list.queryOptions());
  },
  ssr: false,
} as const;
