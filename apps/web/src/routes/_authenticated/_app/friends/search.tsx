import { createFileRoute } from "@tanstack/react-router";
import { Schema } from "effect";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { UserSearchPage } from "#/modules/friends/user-search-page.tsx";
import { UserSearchParams } from "#/modules/friends/user-search-params.ts";

const UserSearchRoute = () => {
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <UserSearchPage
      onSearch={(query) => {
        void navigate({
          replace: true,
          search: query === "" ? {} : { q: query },
        });
      }}
      query={q}
    />
  );
};

export const Route = createFileRoute("/_authenticated/_app/friends/search")({
  validateSearch: Schema.toStandardSchemaV1(UserSearchParams),
  component: UserSearchRoute,
  head: () => ({ meta: [{ title: pageTitle(m.friends_search_title()) }] }),
});
