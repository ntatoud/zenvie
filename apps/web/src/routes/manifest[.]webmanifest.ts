import { createFileRoute } from "@tanstack/react-router";

import { readFeatureFlagsOnServer } from "#/modules/feature-flags/read-feature-flags-on-server.ts";
import { webAppManifest } from "#/modules/pwa/web-app-manifest.ts";

export const Route = createFileRoute("/manifest.webmanifest")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const featureFlags = await readFeatureFlagsOnServer();

        return Response.json(
          webAppManifest({
            christmas: featureFlags["christmas-theme"],
            request,
          }),
          {
            headers: {
              "Cache-Control": "no-cache",
              "Content-Type": "application/manifest+json",
              Vary: "Accept-Language, Cookie, Sec-CH-Prefers-Color-Scheme",
            },
          }
        );
      },
    },
  },
});
