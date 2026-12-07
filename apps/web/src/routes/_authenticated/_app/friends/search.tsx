import { createFileRoute } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { UserSearchPage } from "#/modules/friends/user-search-page.tsx";

export const Route = createFileRoute("/_authenticated/_app/friends/search")({
  component: UserSearchPage,
  head: () => ({ meta: [{ title: pageTitle(m.friends_search_title()) }] }),
});
