import { Schema } from "effect";

import { PictureUrl } from "#/profile-pictures/profile-picture.ts";

/**
 * A Friend of the signed-in User, the URL of their Profile picture (`null`
 * for none), and since when they are Friends.
 */
export class Friend extends Schema.Class<
  Friend,
  { readonly brand: unique symbol }
>("Friend")({
  displayName: Schema.String,
  friendsSince: Schema.DateTimeUtcFromDate,
  handle: Schema.String,
  id: Schema.String,
  pictureUrl: PictureUrl,
}) {}

/**
 * The token of a User's Invite link: 128 random bits in base64url, 22
 * characters. The link is `/invite/<token>`.
 */
export const InviteLink = Schema.Struct({ token: Schema.String });

/** The shape of every Invite link token; anything else is no invite. */
export const INVITE_TOKEN_PATTERN = /^[\w-]{22}$/u;

/**
 * The User an Invite link belongs to, with the URL of their Profile picture
 * (`null` for none).
 */
export const Inviter = Schema.Struct({
  displayName: Schema.String,
  handle: Schema.String,
  id: Schema.String,
  pictureUrl: PictureUrl,
});

export const Invite = Schema.Struct({ inviter: Inviter });

/**
 * An accepted Invite link: the inviter's Handle, now a Friend, unless the link
 * was the User's own.
 */
export const AcceptedInvite = Schema.Struct({ inviterHandle: Schema.String });

/**
 * What removing a Friend cancels, as the caller is warned before: how many
 * Reservations and Contributions the caller holds on the Friend's Wishes. The
 * Friend's on the caller's own Wishes go too, but are never counted: the
 * caller may not know who reserved what.
 */
export const FriendRemoval = Schema.Struct({
  contributions: Schema.Int,
  reservations: Schema.Int,
});

/** The User is not the caller's Friend, or no User has that Handle. A plain tagged struct on the wire. */
export const FriendNotFound = Schema.TaggedStruct("FriendNotFound", {});

/**
 * No Invite link has this token: it never existed, or its User regenerated it
 * away. The same answer for both. A plain tagged struct on the wire.
 */
export const InviteNotFound = Schema.TaggedStruct("InviteNotFound", {});
