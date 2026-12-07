import { createFileRoute } from "@tanstack/react-router";

import { serveOpenGraphImage } from "#/modules/open-graph/serve-open-graph-image.ts";

export const Route = createFileRoute("/og-image/christmas/{$locale}.png")({
  server: {
    handlers: {
      GET: async ({ params, request }) =>
        await serveOpenGraphImage(request, params.locale, { christmas: true }),
    },
  },
});
