import { Clock, Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { Api } from "@zenvie/contracts/api";
import { HealthStatus } from "@zenvie/contracts/system/health-status";

export const SystemHandlers = HttpApiBuilder.group(
  Api,
  "system",
  Effect.fn(function* SystemHandlers(handlers) {
    const startedAt = yield* Clock.currentTimeMillis;

    return handlers.handleAll({
      health: Effect.fn("SystemHandlers.health")(function* health() {
        const now = yield* Clock.currentTimeMillis;

        return HealthStatus.make({ status: "ok", uptimeMs: now - startedAt });
      }),
      wakingReport: Effect.fn("SystemHandlers.wakingReport")(
        function* wakingReport({ payload }) {
          const log =
            payload.outcome === "ready" ? Effect.logInfo : Effect.logWarning;

          yield* log("Waking page", payload);
        }
      ),
    });
  })
);
