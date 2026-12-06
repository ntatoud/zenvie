import { Effect } from "effect";
import { Migrator } from "effect/sql";

import { createSchema } from "#/modules/database/lib/migrations/0001-create-schema.ts";
import { createFeedbackSends } from "#/modules/database/lib/migrations/0002-create-feedback-sends.ts";
import { createNotifications } from "#/modules/database/lib/migrations/0003-create-notifications.ts";
import { addNotificationDetails } from "#/modules/database/lib/migrations/0004-add-notification-details.ts";

// Listed by hand, not read from the file system: the server is bundled into the
// web app, where the migration files do not exist at runtime. A key is
// `<id>_<name>`; ids run from 1 with no gap.
export const migrations = Migrator.fromRecord({
  "0001_create_schema": createSchema,
  "0002_create_feedback_sends": createFeedbackSends,
  "0003_create_notifications": createNotifications,
  "0004_add_notification_details": addNotificationDetails,
});

const runMigrations = Migrator.make({});

/** Applies every pending migration on the SqlClient in context. */
export const migrate = runMigrations({ loader: migrations }).pipe(
  Effect.asVoid
);
