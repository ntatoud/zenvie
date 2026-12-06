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

// Imported, not linked by `?url`: TanStack Start then links it in the head
// of every page, from the build's manifest, and in dev from the module graph,
// bundled (`experimental.bundledDev`) or not. Tailwind skips a `?url` import,
// so the bundled dev server would send the stylesheet uncompiled.
import "#/styles.css";

// Not in development: the worker would serve Vite's modules from its cache.
const REGISTER_SERVICE_WORKER = `navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" });`;

export const Route = createRootRouteWithContext<RouterContext>()({
  // The current User, or `null`: read on the server for the first page, then
  // kept in the query cache until a Sign-in or a Sign-up drops it. The Feature
  // flags never hold a navigation back: in the browser, the cached ones, or
  // every flag off with none (the server's read failed), while they are read
  // again for the next navigation. The server waits for them, and turns every
  // flag off when the read fails rather than failing the page (ADR 0008).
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
      // With the `language` cookie, so its name is in the User's Language.
      {
        crossOrigin: "use-credentials",
        href: "/manifest.webmanifest",
        rel: "manifest",
      },
      // The tab's icon dresses for Christmas with the theme; an installed app keeps its manifest's. No
      // flags when `beforeLoad` failed, as in `RootDocument`.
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
      // iOS reads the status bar of an installed app from here only; the page
      // already pads under it (`viewport-fit=cover`).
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
