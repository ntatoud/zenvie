import { createFileRoute } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { notificationsCollection } from "#/modules/notifications/notifications-collection.ts";
import { NotificationsPage } from "#/modules/notifications/notifications-page.tsx";

export const Route = createFileRoute("/_authenticated/_app/notifications")({
  component: NotificationsPage,
  loader: ({ context }) => {
    notificationsCollection(context.queryClient).preload().catch(reportError);
  },
  head: () => ({ meta: [{ title: pageTitle(m.notifications_title()) }] }),
});
