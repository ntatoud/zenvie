import { Effect } from "effect";
import { Migrator } from "effect/sql";

import { createSchema } from "#/modules/database/lib/migrations/0001-create-schema.ts";
import { createFeedbackSends } from "#/modules/database/lib/migrations/0002-create-feedback-sends.ts";
import { createNotifications } from "#/modules/database/lib/migrations/0003-create-notifications.ts";
import { addNotificationDetails } from "#/modules/database/lib/migrations/0004-add-notification-details.ts";
import { dropUserPictures } from "#/modules/database/lib/migrations/0005-drop-user-pictures.ts";
import { addWishPictureHash } from "#/modules/database/lib/migrations/0006-add-wish-picture-hash.ts";
import { addFindableByName } from "#/modules/database/lib/migrations/0007-add-findable-by-name.ts";
import { createFriendRequests } from "#/modules/database/lib/migrations/0008-create-friend-requests.ts";
import { dropWishImageUrl } from "#/modules/database/lib/migrations/0009-drop-wish-image-url.ts";
import { createContributions } from "#/modules/database/lib/migrations/0010-create-contributions.ts";
import { createPasswordResetRequests } from "#/modules/database/lib/migrations/0011-create-password-reset-requests.ts";
import { verifyEmails } from "#/modules/database/lib/migrations/0012-verify-emails.ts";

export const migrations = Migrator.fromRecord({
  "0001_create_schema": createSchema,
  "0002_create_feedback_sends": createFeedbackSends,
  "0003_create_notifications": createNotifications,
  "0004_add_notification_details": addNotificationDetails,
  "0005_drop_user_pictures": dropUserPictures,
  "0006_add_wish_picture_hash": addWishPictureHash,
  "0007_add_findable_by_name": addFindableByName,
  "0008_create_friend_requests": createFriendRequests,
  "0009_drop_wish_image_url": dropWishImageUrl,
  "0010_create_contributions": createContributions,
  "0011_create_password_reset_requests": createPasswordResetRequests,
  "0012_verify_emails": verifyEmails,
});

const runMigrations = Migrator.make({});

export const migrate = runMigrations({ loader: migrations }).pipe(
  Effect.asVoid
);
