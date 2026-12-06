import { Layer } from "effect";

import { CirclesHandlers } from "#/modules/circles/lib/handlers.ts";
import { Circles } from "#/modules/circles/lib/service.ts";

export const CirclesModule = CirclesHandlers.pipe(Layer.provide(Circles.layer));

export { makeCircleExportQueries } from "#/modules/circles/lib/data-export-queries.ts";
