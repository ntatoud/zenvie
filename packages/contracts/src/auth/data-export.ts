import { DateTime, Schema, Struct } from "effect";

import { Role } from "#/auth/permissions.ts";
import { CurrentPassword } from "#/auth/sign-in.ts";
import { PROFILE_PICTURE_TYPE } from "#/profile-pictures/profile-picture.ts";
import { ArchiveReason } from "#/wishlists/archived-wish.ts";
import { OwnedWish } from "#/wishlists/wish.ts";

export const DataExportInput = Schema.Struct({ password: CurrentPassword });

/**
 * The version of the Data export's format. A section added later keeps it;
 * a field renamed or removed raises it, so a reader knows what it holds.
 */
export const DATA_EXPORT_VERSION = 2;

export const ExportedUser = Schema.Struct({
  displayName: Schema.String,
  email: Schema.String,
  findableByName: Schema.Boolean,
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
 * currency, `archived` null while it is not, `pictureUrl` where its Wish
 * picture loads from, null for none. Never a Reservation on it.
 */
export const ExportedWish = Schema.Struct({
  archived: Schema.NullOr(ExportedArchive),
  createdAt: Schema.DateTimeUtcFromDate,
  ...Struct.pick(OwnedWish.fields, [
    "note",
    "pictureUrl",
    "price",
    "title",
    "url",
  ]),
});

/**
 * One of the User's live Wishlists with its live Wishes, archived ones
 * included. Never a Secret Wish a Friend added to it.
 */
export const ExportedWishlist = Schema.Struct({
  audience: ExportedAudience,
  createdAt: Schema.DateTimeUtcFromDate,
  currency: Schema.String,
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
 * A Friend request still pending, as the User sees it: of the other User, only
 * what identifies them, and when it was sent. Whether a sent one was declined
 * stays out, as it does in the app.
 */
export const ExportedFriendRequest = Schema.Struct({
  ...ExportedFriendName.fields,
  sentAt: Schema.DateTimeUtcFromDate,
});

/**
 * The User's pending Friend requests: those they `sent`, a silently declined
 * one included, and those they `received` and have not answered.
 */
export const ExportedFriendRequests = Schema.Struct({
  received: Schema.Array(ExportedFriendRequest),
  sent: Schema.Array(ExportedFriendRequest),
});

/** Another Friend's Contribution to a Reservation the User made. */
export const ExportedReceivedContribution = Schema.Struct({
  amount: Schema.NullOr(Schema.Int),
  comment: Schema.NullOr(Schema.String),
  contributedAt: Schema.DateTimeUtcFromDate,
  contributorHandle: Schema.String,
});

/**
 * A Reservation the User made, with the Wish it reserves as the User last
 * saw it, and whether its Owner archived or deleted it since. A Wish on a
 * deleted Wishlist counts as deleted. `contributions`, oldest first, are
 * other Friends' shares in it, their amounts in minor units of `currency`.
 */
export const ExportedReservation = Schema.Struct({
  archived: Schema.Boolean,
  comment: Schema.NullOr(Schema.String),
  contributions: Schema.Array(ExportedReceivedContribution),
  currency: Schema.String,
  deleted: Schema.Boolean,
  openToSharing: Schema.Boolean,
  ownerHandle: Schema.String,
  reservedAt: Schema.DateTimeUtcFromDate,
  wishTitle: Schema.String,
});

/**
 * A Contribution the User made to another Friend's Reservation: `amount` in
 * minor units of `currency`, the Wishlist's. As for a Reservation, a Wish on
 * a deleted Wishlist counts as deleted.
 */
export const ExportedContribution = Schema.Struct({
  amount: Schema.NullOr(Schema.Int),
  archived: Schema.Boolean,
  comment: Schema.NullOr(Schema.String),
  contributedAt: Schema.DateTimeUtcFromDate,
  currency: Schema.String,
  deleted: Schema.Boolean,
  ownerHandle: Schema.String,
  reserverHandle: Schema.String,
  wishTitle: Schema.String,
});

/**
 * A Secret Wish the User added to a Friend's Wishlist. `price` is in minor
 * units of `currency`, the Wishlist's; `pictureUrl` as on the User's own
 * Wishes. Who reserved it stays out: that is another User's Reservation.
 */
export const ExportedSecretWish = Schema.Struct({
  currency: Schema.String,
  deleted: Schema.Boolean,
  note: Schema.NullOr(Schema.String),
  ownerHandle: Schema.String,
  pictureUrl: Schema.NullOr(Schema.String),
  price: Schema.NullOr(Schema.Int),
  title: Schema.String,
  url: Schema.NullOr(Schema.String),
});

/**
 * The User's Profile picture: the URL its WebP loads from, and its media
 * type, so a reader can show it without guessing.
 */
export const ExportedProfilePicture = Schema.Struct({
  mediaType: Schema.Literal(PROFILE_PICTURE_TYPE),
  url: Schema.String,
});

/**
 * A Data export: what the app keeps about the User, as JSON a person and
 * another app read. `format` and `version` tell a reader what the file is;
 * later sections join beside the others. `inviteLink` is null while the User
 * has never had one, `profilePicture` while they have none.
 */
export const DataExport = Schema.Struct({
  circles: Schema.Array(ExportedCircle),
  contributions: Schema.Array(ExportedContribution),
  exportedAt: Schema.DateTimeUtcFromDate,
  format: Schema.Literal("zenvie-data-export"),
  friendRequests: ExportedFriendRequests,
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
