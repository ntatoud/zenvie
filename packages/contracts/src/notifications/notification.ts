import { Schema } from "effect";

import { PictureUrl } from "#/profile-pictures/profile-picture.ts";
import { ArchiveReason } from "#/wishlists/archived-wish.ts";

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
  "friend-request",
  "friend-request-accepted",
  "contribution-added",
  "contribution-withdrawn",
  "contribution-cancelled",
]);

const OtherUser = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  pictureUrl: PictureUrl,
});

const notificationFields = {
  id: Schema.String,
  read: Schema.Boolean,
  updatedAt: Schema.DateTimeUtcFromDate,
};

/** The User is now Friends with `friend`: one of them accepted the other's Invite link. */
export const NewFriendNotification = Schema.Struct({
  ...notificationFields,
  friend: OtherUser,
  kind: NotificationKind.pick(["new-friend"]),
});

/**
 * `requester` sent the User a Friend request, still pending: it hides once the
 * request is cancelled, declined or ended. Read live; opens the received
 * requests.
 */
export const FriendRequestNotification = Schema.Struct({
  ...notificationFields,
  kind: NotificationKind.pick(["friend-request"]),
  requester: OtherUser,
});

/**
 * Left to the requester, never to the User who accepted, nor when an Invite
 * link made them Friends (that leaves a new Friend). Hides with the Friendship.
 */
export const FriendRequestAcceptedNotification = Schema.Struct({
  ...notificationFields,
  friend: OtherUser,
  kind: NotificationKind.pick(["friend-request-accepted"]),
});

/**
 * What a Reservation Notification is worded from, kept as it was when it was
 * left: the Wish, Wishlist or Friend may be gone by the time it is read.
 * Names are display names, never Handles. `contributed`: the User only
 * contributed to the Reservation, or Reservations, it is about.
 */
export const WishDetails = Schema.Struct({
  contributed: Schema.optionalKey(Schema.Boolean),
  ownerName: Schema.String,
  wishTitle: Schema.String,
});

export const WishArchivedDetails = Schema.Struct({
  ...WishDetails.fields,
  reason: ArchiveReason,
});

export const WishlistDetails = Schema.Struct({
  contributed: Schema.optionalKey(Schema.Boolean),
  ownerName: Schema.String,
  wishlistName: Schema.String,
});

export const FriendDetails = Schema.Struct({
  contributed: Schema.optionalKey(Schema.Boolean),
  friendName: Schema.String,
});

/** Who added or withdrew a Contribution to the User's Reservation, and of which Wish. */
export const ContributionDetails = Schema.Struct({
  contributorName: Schema.String,
  ownerName: Schema.String,
  wishTitle: Schema.String,
});

/** Whose Reservation ended, taking the User's Contribution with it. */
export const ContributionCancelledDetails = Schema.Struct({
  ownerName: Schema.String,
  reserverName: Schema.String,
  wishTitle: Schema.String,
});

export const WishChangedNotification = Schema.Struct({
  ...notificationFields,
  ...WishDetails.fields,
  kind: NotificationKind.pick(["wish-changed"]),
});

export const WishArchivedNotification = Schema.Struct({
  ...notificationFields,
  ...WishArchivedDetails.fields,
  kind: NotificationKind.pick(["wish-archived"]),
});

export const WishDeletedNotification = Schema.Struct({
  ...notificationFields,
  ...WishDetails.fields,
  kind: NotificationKind.pick(["wish-deleted"]),
});

export const WishlistDeletedNotification = Schema.Struct({
  ...notificationFields,
  ...WishlistDetails.fields,
  kind: NotificationKind.pick(["wishlist-deleted"]),
});

export const ReservationsCancelledNotification = Schema.Struct({
  ...notificationFields,
  ...FriendDetails.fields,
  kind: NotificationKind.pick(["reservations-cancelled"]),
});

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

/** A Friend added a Contribution to the User's Reservation. */
export const ContributionAddedNotification = Schema.Struct({
  ...notificationFields,
  ...ContributionDetails.fields,
  kind: NotificationKind.pick(["contribution-added"]),
});

/** A Friend withdrew their Contribution to the User's Reservation. */
export const ContributionWithdrawnNotification = Schema.Struct({
  ...notificationFields,
  ...ContributionDetails.fields,
  kind: NotificationKind.pick(["contribution-withdrawn"]),
});

/**
 * The Reservation the User contributed to ended: its User cancelled it, left
 * Zenvie, or is no longer Friends with the Owner. The Contribution went with it.
 */
export const ContributionCancelledNotification = Schema.Struct({
  ...notificationFields,
  ...ContributionCancelledDetails.fields,
  kind: NotificationKind.pick(["contribution-cancelled"]),
});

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
  FriendRequestNotification,
  FriendRequestAcceptedNotification,
  ContributionAddedNotification,
  ContributionWithdrawnNotification,
  ContributionCancelledNotification,
]);

export const UnreadCount = Schema.Struct({ count: Schema.Int });

/** The User has no Notification with that id. A plain tagged struct on the wire. */
export const NotificationNotFound = Schema.TaggedStruct(
  "NotificationNotFound",
  {}
);
