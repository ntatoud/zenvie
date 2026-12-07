import { createFileRoute } from "@tanstack/react-router";

import { offlineDocument } from "#/modules/pwa/offline-document.ts";

export const Route = createFileRoute("/offline")({
  server: {
    handlers: {
      GET: () =>
        new Response(offlineDocument(), {
          headers: {
            "Cache-Control": "no-cache",
            "Content-Type": "text/html; charset=utf-8",
          },
        }),
    },
  },
});
