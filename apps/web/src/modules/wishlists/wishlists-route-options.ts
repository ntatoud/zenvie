import type { QueryClient } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { wishesCollection } from "#/modules/wishlists/wishes-collection.ts";
import { wishlistsCollection } from "#/modules/wishlists/wishlists-collection.ts";

/**
 * The loader starts the Wishlists collection reading without awaiting it, so
 * hovering or touching the tab reads ahead (ADR 0009, on the collection since
 * ADR 0019).
 */
export const wishlistsRouteOptions = {
  head: () => ({ meta: [{ title: pageTitle(m.wishlists_page_title()) }] }),
  loader: ({
    context,
  }: {
    readonly context: { readonly queryClient: QueryClient };
  }) => {
    wishlistsCollection(context.queryClient).preload().catch(reportError);
  },
} as const;

export const wishlistRouteOptions = {
  ...wishlistsRouteOptions,
  loader: ({
    context,
    params,
  }: {
    readonly context: { readonly queryClient: QueryClient };
    readonly params: { readonly id: string };
  }) => {
    wishlistsRouteOptions.loader({ context });
    wishesCollection(context.queryClient, params.id)
      .preload()
      .catch(reportError);
  },
} as const;
