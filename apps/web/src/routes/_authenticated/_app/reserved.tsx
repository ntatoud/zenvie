import { createFileRoute } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { reservedCollection } from "#/modules/reserved/reserved-collection.ts";
import { ReservedPage } from "#/modules/reserved/reserved-page.tsx";

export const Route = createFileRoute("/_authenticated/_app/reserved")({
  component: ReservedPage,
  loader: ({ context }) => {
    reservedCollection(context.queryClient).preload().catch(reportError);
  },
  head: () => ({ meta: [{ title: pageTitle(m.reserved_title()) }] }),
});
