import { Layer } from "effect";

import { NotificationsHandlers } from "#/modules/notifications/lib/handlers.ts";
import { Notifications } from "#/modules/notifications/lib/service.ts";

/**
 * The Notifications endpoints of the `Api`. Requires the database and
 * `AuthenticatedLive`. Nothing outside this module imports its `lib/`.
 */
export const NotificationsModule = NotificationsHandlers.pipe(
  Layer.provide(Notifications.layer)
);

/** Leaves a User a Notification, for a module whose action concerns them. */
export { Notifications } from "#/modules/notifications/lib/service.ts";

/** A Notification about a Wish, for the module that leaves it. */
export type { WishSubject } from "#/modules/notifications/lib/service.ts";
