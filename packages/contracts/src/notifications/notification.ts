import { Schema } from "effect";

import { PictureHash } from "#/profile-pictures/profile-picture.ts";
import { ArchiveReason } from "#/wishlists/archived-wish.ts";

/** The kinds of Notification, which the server stores as they are. */
export const NotificationKind = Schema.Literals([
  "new-friend",
  "wish-changed",
  "wish-archived",
  "wish-deleted",
  "wishlist-deleted",
  "reservations-cancelled",
  "friend-left",
  "shared-wishlist",
  "secret-wish-reserved",
]);

/**
 * Another User a Notification is about, with the hash of their Profile picture
 * (`null` for none).
 */
const OtherUser = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  pictureHash: PictureHash,
});

const notificationFields = {
  id: Schema.String,
  read: Schema.Boolean,
  /** When it was left, or last updated while unread. */
  updatedAt: Schema.DateTimeUtcFromDate,
};

/** The User is now Friends with `friend`: one of them accepted the other's Invite link. */
export const NewFriendNotification = Schema.Struct({
  ...notificationFields,
  friend: OtherUser,
  kind: NotificationKind.pick(["new-friend"]),
});

/**
 * What a Reservation Notification is worded from, kept as it was when it was
 * left: the Wish, Wishlist or Friend may be gone by the time it is read.
 * Names are display names, never Handles.
 */
export const WishDetails = Schema.Struct({
  ownerName: Schema.String,
  wishTitle: Schema.String,
});

export const WishArchivedDetails = Schema.Struct({
  ...WishDetails.fields,
  reason: ArchiveReason,
});

export const WishlistDetails = Schema.Struct({
  ownerName: Schema.String,
  wishlistName: Schema.String,
});

export const FriendDetails = Schema.Struct({ friendName: Schema.String });

/** The Owner changed the title, link, price or note of a Wish the User reserved. */
export const WishChangedNotification = Schema.Struct({
  ...notificationFields,
  ...WishDetails.fields,
  kind: NotificationKind.pick(["wish-changed"]),
});

/** The Owner archived a Wish the User reserved, for `reason`. */
export const WishArchivedNotification = Schema.Struct({
  ...notificationFields,
  ...WishArchivedDetails.fields,
  kind: NotificationKind.pick(["wish-archived"]),
});

/** The Owner deleted a Wish the User reserved. */
export const WishDeletedNotification = Schema.Struct({
  ...notificationFields,
  ...WishDetails.fields,
  kind: NotificationKind.pick(["wish-deleted"]),
});

/** The Owner deleted a Wishlist on which the User reserved Wishes. */
export const WishlistDeletedNotification = Schema.Struct({
  ...notificationFields,
  ...WishlistDetails.fields,
  kind: NotificationKind.pick(["wishlist-deleted"]),
});

/** `friendName` ended their Friendship with the User, which cancelled the User's Reservations on their Wishlists. */
export const ReservationsCancelledNotification = Schema.Struct({
  ...notificationFields,
  ...FriendDetails.fields,
  kind: NotificationKind.pick(["reservations-cancelled"]),
});

/** `friendName` deleted themselves, which ended the User's Reservations on their Wishlists. */
export const FriendLeftNotification = Schema.Struct({
  ...notificationFields,
  ...FriendDetails.fields,
  kind: NotificationKind.pick(["friend-left"]),
});

/**
 * `owner`, a Friend, shared `wishlist` with the User: it became visible to
 * them, never saying to whom else. Read live, like a new Friend.
 */
export const SharedWishlistNotification = Schema.Struct({
  ...notificationFields,
  kind: NotificationKind.pick(["shared-wishlist"]),
  owner: OtherUser,
  wishlist: Schema.Struct({ id: Schema.String, name: Schema.String }),
});

/**
 * Another Friend, `reserver`, reserved a Secret Wish the User added to
 * `owner`'s Wishlist. Read live, like a new Friend; opens that Wishlist.
 */
export const SecretWishReservedNotification = Schema.Struct({
  ...notificationFields,
  kind: NotificationKind.pick(["secret-wish-reserved"]),
  owner: Schema.Struct({ handle: Schema.String }),
  reserver: OtherUser,
  wish: Schema.Struct({ title: Schema.String }),
  wishlistId: Schema.String,
});

// Plain structs, not classes: the web app words each kind in the reader's
// Language, so the server sends what it is about, never text.
/** A Notification, by its kind, with what the web app words it from. */
export const Notification = Schema.Union([
  NewFriendNotification,
  WishChangedNotification,
  WishArchivedNotification,
  WishDeletedNotification,
  WishlistDeletedNotification,
  ReservationsCancelledNotification,
  FriendLeftNotification,
  SharedWishlistNotification,
  SecretWishReservedNotification,
]);

/** How many unread Notifications the User can see. */
export const UnreadCount = Schema.Struct({ count: Schema.Int });

/** The User has no Notification with that id. A plain tagged struct on the wire. */
export const NotificationNotFound = Schema.TaggedStruct(
  "NotificationNotFound",
  {}
);
