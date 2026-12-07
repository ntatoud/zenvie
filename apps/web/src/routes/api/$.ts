import { createFileRoute } from "@tanstack/react-router";

import { handler } from "@zenvie/server/handler";

export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      ANY: async ({ request }) => await handler(request),
    },
  },
});
