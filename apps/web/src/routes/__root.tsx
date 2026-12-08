import { createRootRouteWithContext } from "@tanstack/react-router";

import { ALL_FLAGS_OFF } from "@zenvie/contracts/feature-flags/feature-flag";
import { m } from "@zenvie/i18n/messages";

import { readCachedFirst } from "#/lib/read-cached-first.ts";
import { pageTitle } from "#/modules/app/page-title.ts";
import { currentUserQueryOptions } from "#/modules/auth/current-user.ts";
import { featureFlagsQueryOptions } from "#/modules/feature-flags/feature-flags.ts";
import { openGraphMeta } from "#/modules/open-graph/open-graph-meta.ts";
import { CATCH_INSTALL_PROMPT } from "#/modules/pwa/install-prompt.ts";
import { RootDocument } from "#/modules/root/root-document.tsx";
import type { RouterContext } from "#/router.tsx";

import "#/styles.css";

const UNREGISTER_RETIRED_SERVICE_WORKER = `navigator.serviceWorker?.getRegistrations().then((all) => all.forEach((r) => r.unregister()));
globalThis.caches?.keys().then((names) => names.filter((n) => n.startsWith("zenvie-assets-") || n.startsWith("wishlist-offline-")).forEach((n) => caches.delete(n)));`;

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context }) => {
    const [currentUser, featureFlags] = await Promise.all([
      context.queryClient.query({
        ...currentUserQueryOptions,
        staleTime: "static",
      }),
      readCachedFirst(
        context.queryClient,
        featureFlagsQueryOptions,
        ALL_FLAGS_OFF
      ),
    ]);

    return { currentUser, featureFlags };
  },
  head: ({ match }) => ({
    links: [
      {
        crossOrigin: "use-credentials",
        href: "/manifest.webmanifest",
        rel: "manifest",
      },
      {
        href: match.context.featureFlags?.["christmas-theme"]
          ? "/icons/icon-christmas.svg"
          : "/icons/icon.svg",
        rel: "icon",
        type: "image/svg+xml",
      },
      { href: "/apple-touch-icon.png", rel: "apple-touch-icon" },
    ],
    meta: [
      { charSet: "utf-8" },
      {
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
        name: "viewport",
      },
      { content: m.app_description(), name: "description" },
      {
        content: "black-translucent",
        name: "apple-mobile-web-app-status-bar-style",
      },
      { title: pageTitle() },
      ...openGraphMeta({
        christmas: match.context.featureFlags?.["christmas-theme"],
      }),
    ],
    scripts: [
      { children: CATCH_INSTALL_PROMPT },
      { children: UNREGISTER_RETIRED_SERVICE_WORKER },
    ],
  }),
  shellComponent: RootDocument,
});
