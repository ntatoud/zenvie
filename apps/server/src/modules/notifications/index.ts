import { Layer } from "effect";

import { NotificationsHandlers } from "#/modules/notifications/lib/handlers.ts";
import { Notifications } from "#/modules/notifications/lib/service.ts";

export const NotificationsModule = NotificationsHandlers.pipe(
  Layer.provide(Notifications.layer)
);

export { Notifications } from "#/modules/notifications/lib/service.ts";

export type { WishSubject } from "#/modules/notifications/lib/service.ts";
