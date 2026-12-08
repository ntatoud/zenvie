import { createFileRoute } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { circlesCollection } from "#/modules/circles/circles-collection.ts";
import { CirclesPage } from "#/modules/circles/circles-page.tsx";

export const Route = createFileRoute("/_authenticated/_app/friends/circles")({
  component: CirclesPage,
  loader: ({ context }) => {
    circlesCollection(context.queryClient).preload().catch(reportError);
  },
  head: () => ({ meta: [{ title: pageTitle(m.circles_title()) }] }),
});
