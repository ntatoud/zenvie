import { createFileRoute } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { prefetchInBrowser } from "#/lib/prefetch-in-browser.ts";
import { pageTitle } from "#/modules/app/page-title.ts";
import { FriendsPage } from "#/modules/friends/friends-page.tsx";

export const Route = createFileRoute("/_authenticated/_app/friends/")({
  component: FriendsPage,
  loader: ({ context }) => {
    prefetchInBrowser(context.queryClient, api.friends.requests.queryOptions());
    prefetchInBrowser(context.queryClient, api.friends.list.queryOptions());
  },
  head: () => ({ meta: [{ title: pageTitle(m.friends_title()) }] }),
});
