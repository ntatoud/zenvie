import { createFileRoute } from "@tanstack/react-router";

import { readFeatureFlagsOnServer } from "#/modules/feature-flags/read-feature-flags-on-server.ts";
import { wakingDocument } from "#/modules/pwa/waking-document.ts";

export const Route = createFileRoute("/waking")({
  server: {
    handlers: {
      GET: async () => {
        const featureFlags = await readFeatureFlagsOnServer();

        return new Response(
          wakingDocument({ christmas: featureFlags["christmas-theme"] }),
          {
            headers: {
              "Cache-Control": "no-cache",
              "Content-Type": "text/html; charset=utf-8",
            },
          }
        );
      },
    },
  },
});
