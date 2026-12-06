import { DateTime, Schema } from "effect";

import { Role } from "#/auth/permissions.ts";
import { CurrentPassword } from "#/auth/sign-in.ts";
import { PROFILE_PICTURE_TYPE } from "#/profile-pictures/profile-picture.ts";
import { ArchiveReason } from "#/wishlists/archived-wish.ts";

export const DataExportInput = Schema.Struct({ password: CurrentPassword });

/**
 * The version of the Data export's format. A section added later keeps it;
 * a field renamed or removed raises it, so a reader knows what it holds.
 */
export const DATA_EXPORT_VERSION = 1;

export const ExportedUser = Schema.Struct({
  displayName: Schema.String,
  email: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  role: Schema.NullOr(Role),
  signedUpAt: Schema.DateTimeUtcFromDate,
});

/**
 * One of the User's Sessions, as the app keeps it: no device or IP is stored,
 * and its credential never leaves the server.
 */
export const ExportedSession = Schema.Struct({
  expiresAt: Schema.DateTimeUtcFromDate,
  id: Schema.String,
  lastsUntil: Schema.DateTimeUtcFromDate,
  signedInAt: Schema.DateTimeUtcFromDate,
});

export const ExportedFriendName = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
});

/**
 * Who sees a Wishlist: All Friends, Only me, or Some, naming its Circles by
 * name and its Friends by Handle.
 */
export const ExportedAudience = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("all-friends") }),
  Schema.Struct({ kind: Schema.Literal("only-me") }),
  Schema.Struct({
    circles: Schema.Array(Schema.String),
    friends: Schema.Array(ExportedFriendName),
    kind: Schema.Literal("some"),
  }),
]);

export const ExportedArchive = Schema.Struct({
  archivedAt: Schema.DateTimeUtcFromDate,
  reason: ArchiveReason,
});

/**
 * One of the User's own Wishes: `price` in minor units of its Wishlist's
 * currency, `archived` null while it is not. Never a Reservation on it.
 */
export const ExportedWish = Schema.Struct({
  archived: Schema.NullOr(ExportedArchive),
  createdAt: Schema.DateTimeUtcFromDate,
  /** The link to the Wish's image on another site, or `null`. */
  imageUrl: Schema.NullOr(Schema.String),
  note: Schema.NullOr(Schema.String),
  price: Schema.NullOr(Schema.Finite),
  title: Schema.String,
  url: Schema.NullOr(Schema.String),
});

/**
 * One of the User's live Wishlists with its live Wishes, archived ones
 * included. Never a Secret Wish a Friend added to it.
 */
export const ExportedWishlist = Schema.Struct({
  audience: ExportedAudience,
  createdAt: Schema.DateTimeUtcFromDate,
  currency: Schema.String,
  /** `YYYY-MM-DD`, or `null` when unset. */
  eventDate: Schema.NullOr(Schema.String),
  name: Schema.String,
  wishes: Schema.Array(ExportedWish),
});

export const ExportedCircle = Schema.Struct({
  members: Schema.Array(ExportedFriendName),
  name: Schema.String,
});

/**
 * One of the User's Friends: of another User, the export holds only what
 * identifies them.
 */
export const ExportedFriend = Schema.Struct({
  ...ExportedFriendName.fields,
  friendsSince: Schema.DateTimeUtcFromDate,
});

/**
 * A Reservation the User made, with the Wish it reserves as the User last
 * saw it, and whether its Owner archived or deleted it since. A Wish on a
 * deleted Wishlist counts as deleted.
 */
export const ExportedReservation = Schema.Struct({
  archived: Schema.Boolean,
  comment: Schema.NullOr(Schema.String),
  deleted: Schema.Boolean,
  ownerHandle: Schema.String,
  reservedAt: Schema.DateTimeUtcFromDate,
  wishTitle: Schema.String,
});

/**
 * A Secret Wish the User added to a Friend's Wishlist. `price` is in minor
 * units of `currency`, the Wishlist's. Who reserved it stays out: that is
 * another User's Reservation.
 */
export const ExportedSecretWish = Schema.Struct({
  currency: Schema.String,
  deleted: Schema.Boolean,
  note: Schema.NullOr(Schema.String),
  ownerHandle: Schema.String,
  price: Schema.NullOr(Schema.Int),
  title: Schema.String,
  url: Schema.NullOr(Schema.String),
});

/**
 * The User's Profile picture: its WebP bytes, base64 in the JSON, and their
 * media type, so a reader can show it without guessing.
 */
export const ExportedProfilePicture = Schema.Struct({
  base64: Schema.Uint8ArrayFromBase64,
  mediaType: Schema.Literal(PROFILE_PICTURE_TYPE),
});

/**
 * A Data export: what the app keeps about the User, as JSON a person and
 * another app read. `format` and `version` tell a reader what the file is;
 * later sections join beside the others. `inviteLink` is null while the User
 * has never had one, `profilePicture` while they have none.
 */
export const DataExport = Schema.Struct({
  circles: Schema.Array(ExportedCircle),
  exportedAt: Schema.DateTimeUtcFromDate,
  format: Schema.Literal("zenvie-data-export"),
  friends: Schema.Array(ExportedFriend),
  inviteLink: Schema.NullOr(Schema.String),
  profilePicture: Schema.NullOr(ExportedProfilePicture),
  reservations: Schema.Array(ExportedReservation),
  secretWishes: Schema.Array(ExportedSecretWish),
  sessions: Schema.Array(ExportedSession),
  user: ExportedUser,
  version: Schema.Literal(DATA_EXPORT_VERSION),
  wishlists: Schema.Array(ExportedWishlist),
});

/** The file a Data export downloads as: `zenvie-export-<handle>-<YYYY-MM-DD>.json`. */
export const dataExportFileName = (
  dataExport: Pick<typeof DataExport.Type, "exportedAt" | "user">
) =>
  `zenvie-export-${dataExport.user.handle}-${DateTime.formatIsoDateUtc(dataExport.exportedAt)}.json`;
