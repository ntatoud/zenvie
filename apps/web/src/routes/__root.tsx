import { createRootRouteWithContext } from "@tanstack/react-router";

import { ALL_FLAGS_OFF } from "@zenvie/contracts/feature-flags/feature-flag";
import { m } from "@zenvie/i18n/messages";

import { readWithoutWaiting } from "#/lib/read-without-waiting.ts";
import { pageTitle } from "#/modules/app/page-title.ts";
import { currentUserQueryOptions } from "#/modules/auth/current-user.ts";
import { featureFlagsQueryOptions } from "#/modules/feature-flags/feature-flags.ts";
import { openGraphMeta } from "#/modules/open-graph/open-graph-meta.ts";
import { CATCH_INSTALL_PROMPT } from "#/modules/pwa/install-prompt.ts";
import { RootDocument } from "#/modules/root/root-document.tsx";
import type { RouterContext } from "#/router.tsx";

// Not a `?url` import: Start links it in every head, and Tailwind skips `?url` in the bundled dev server.
import "#/styles.css";

// Not in development: the worker would serve Vite's modules from its cache.
const REGISTER_SERVICE_WORKER = `navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" });`;

export const Route = createRootRouteWithContext<RouterContext>()({
  // Flags never hold a navigation back in the browser; the server waits, and turns all off on failure (ADR 0008).
  beforeLoad: async ({ context }) => {
    const [currentUser, featureFlags] = await Promise.all([
      context.queryClient.query({
        ...currentUserQueryOptions,
        staleTime: "static",
      }),
      readWithoutWaiting(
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
      // No flags when `beforeLoad` failed, as in `RootDocument`.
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
      ...(import.meta.env.PROD ? [{ children: REGISTER_SERVICE_WORKER }] : []),
    ],
  }),
  shellComponent: RootDocument,
});
