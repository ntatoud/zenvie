import { Schema } from "effect";

import { PictureUrl } from "#/profile-pictures/profile-picture.ts";

/**
 * The other side of a pending Friend request: all either side sees of the
 * other until they are Friends, and when it was sent.
 */
export const FriendRequest = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  pictureUrl: PictureUrl,
  sentAt: Schema.DateTimeUtcFromDate,
});

/**
 * The signed-in User's pending Friend requests: those they received and have
 * not declined, newest first, and those they sent, by display name. A
 * declined one stays among the requester's `sent`.
 */
export const FriendRequests = Schema.Struct({
  received: Schema.Array(FriendRequest),
  sent: Schema.Array(FriendRequest),
});

/**
 * What sending a Friend request did: `pending` while the other has not
 * answered it, `friends` when they had asked the caller too, or were already
 * Friends.
 */
export const SentFriendRequest = Schema.Struct({
  status: Schema.Literals(["pending", "friends"]),
});

/** No User other than the caller has that Handle. A plain tagged struct on the wire. */
export const UserNotFound = Schema.TaggedStruct("UserNotFound", {});

/** No pending Friend request between the caller and that Handle, in the direction asked. A plain tagged struct on the wire. */
export const FriendRequestNotFound = Schema.TaggedStruct(
  "FriendRequestNotFound",
  {}
);
