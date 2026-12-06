import { Layer } from "effect";

import { FriendsHandlers } from "#/modules/friends/lib/handlers.ts";
import { Friends } from "#/modules/friends/lib/service.ts";

/**
 * The Friends and Invite link endpoints of the `Api`. Requires the database
 * and `AuthenticatedLive`. Nothing outside this module imports its `lib/`.
 */
export const FriendsModule = FriendsHandlers.pipe(Layer.provide(Friends.layer));

/** Who is whose Friend, for a module that shows a Friend's things. */
export { Friends } from "#/modules/friends/lib/service.ts";

/** The Friends and the Invite link of a Data export; the `me` module reads them. */
export { makeFriendExportQueries } from "#/modules/friends/lib/data-export-queries.ts";
