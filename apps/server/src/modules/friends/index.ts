import { Layer } from "effect";

import { FriendsHandlers } from "#/modules/friends/lib/handlers.ts";
import { Friends } from "#/modules/friends/lib/service.ts";

export const FriendsModule = FriendsHandlers.pipe(Layer.provide(Friends.layer));

export { Friends } from "#/modules/friends/lib/service.ts";

export { makeFriendExportQueries } from "#/modules/friends/lib/data-export-queries.ts";
