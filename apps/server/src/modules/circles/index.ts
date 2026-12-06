import { Layer } from "effect";

import { CirclesHandlers } from "#/modules/circles/lib/handlers.ts";
import { Circles } from "#/modules/circles/lib/service.ts";

/**
 * The Circles endpoints of the `Api`: the signed-in User's named sets of
 * Friends. Requires the database and `AuthenticatedLive`. Nothing outside this
 * module imports its `lib/`.
 */
export const CirclesModule = CirclesHandlers.pipe(Layer.provide(Circles.layer));

/** The Circles of a Data export; the `me` module reads them. */
export { makeCircleExportQueries } from "#/modules/circles/lib/data-export-queries.ts";
