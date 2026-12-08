import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api";

import { HealthStatus } from "#/system/health-status.ts";

export class SystemApi extends HttpApiGroup.make("system", {
  topLevel: true,
}).add(
  HttpApiEndpoint.get("health", "/health", {
    success: HealthStatus,
  }).annotateMerge(
    OpenApi.annotations({
      description:
        "Whether the server is up, and for how long. Needs no Session.",
    })
  )
) {}
