import { createFileRoute } from "@tanstack/react-router";

import source from "#/modules/pwa/service-worker/sw.js?raw";

export const Route = createFileRoute("/sw.js")({
  server: {
    handlers: {
      GET: () =>
        new Response(source, {
          headers: {
            "Cache-Control": "no-cache",
            "Content-Type": "text/javascript; charset=utf-8",
          },
        }),
    },
  },
});
