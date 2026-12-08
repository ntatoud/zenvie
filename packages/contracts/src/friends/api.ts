import { Schema } from "effect";
import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
  OpenApi,
} from "effect/http-api";

import { Authenticated } from "#/auth/authenticated.ts";
import { documented } from "#/auth/permissions.ts";
import {
  AcceptedInvite,
  Friend,
  FriendNotFound,
  FriendRemoval,
  Invite,
  InviteLink,
  InviteNotFound,
} from "#/friends/friend.ts";
import { UserSearch, UserSearchQuery } from "#/friends/user-search.ts";
import { HTTP_NOT_FOUND } from "#/http-status.ts";

const TokenParams = { token: Schema.String };

export class FriendsApi extends HttpApiGroup.make("friends")
  .add(
    HttpApiEndpoint.get("list", "/friends", {
      success: Schema.Array(Friend),
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "friends:list",
          "The signed-in User's Friends, by display name, each with the date they became Friends."
        )
      )
  )
  .add(
    HttpApiEndpoint.get("friend", "/friends/:handle", {
      error: FriendNotFound.pipe(HttpApiSchema.status(HTTP_NOT_FOUND)),
      params: { handle: Schema.String },
      success: Friend,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "friends:read",
          "One Friend of the signed-in User, by Handle in any letter case. 404 when no User has that Handle or they are not a Friend, the caller included."
        )
      )
  )
  .add(
    HttpApiEndpoint.get("removal", "/friends/:handle/removal", {
      error: FriendNotFound.pipe(HttpApiSchema.status(HTTP_NOT_FOUND)),
      params: { handle: Schema.String },
      success: FriendRemoval,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "friends:remove",
          "What removing a Friend would cancel: how many Reservations the signed-in User holds on the Friend's Wishes, archived and deleted ones included. Theirs on the caller's Wishes are not counted. 404 as for reading a Friend."
        )
      )
  )
  .add(
    HttpApiEndpoint.delete("remove", "/friends/:handle", {
      error: FriendNotFound.pipe(HttpApiSchema.status(HTTP_NOT_FOUND)),
      params: { handle: Schema.String },
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "friends:remove",
          "Ends the Friendship with a Friend, cancels every Reservation across it, both ways, archived and deleted Wishes included, and takes each out of the other's Circles and out of the Audiences of the other's Wishlists, in one transaction: a Some left naming nobody becomes Only me. The Friend gets no message. 404 as for reading a Friend."
        )
      )
  )
  .add(
    HttpApiEndpoint.get("search", "/user-search", {
      query: { query: UserSearchQuery },
      success: UserSearch,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "users:search",
          "Other Users whose Handle, or any word of whose display name, starts with the query, in any letter case and with or without accents. An exact Handle first, then those who share the most Friends with the caller, then by display name; the caller never. At most 20, with `hasMore` when more match. 400 for a query under 3 characters once trimmed."
        )
      )
  )
  .add(
    HttpApiEndpoint.get("inviteLink", "/friends/invite-link", {
      success: InviteLink,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "invite-link:read",
          "The token of the signed-in User's Invite link, created on first use. The link is `/invite/<token>`."
        )
      )
  )
  .add(
    HttpApiEndpoint.post("regenerateInviteLink", "/friends/invite-link", {
      success: InviteLink,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "invite-link:regenerate",
          "Replaces the signed-in User's Invite link with a new token. The old token stops working at once; existing Friendships stay."
        )
      )
  )
  .add(
    HttpApiEndpoint.get("invite", "/invites/:token", {
      error: InviteNotFound.pipe(HttpApiSchema.status(HTTP_NOT_FOUND)),
      params: TokenParams,
      success: Invite,
    }).annotateMerge(
      OpenApi.annotations({
        description:
          "Whose Invite link a token is. Needs no Session: anyone holding the token reads it. 404 for a token that never existed or was regenerated away.",
      })
    )
  )
  .add(
    HttpApiEndpoint.post("accept", "/invites/:token/accept", {
      error: InviteNotFound.pipe(HttpApiSchema.status(HTTP_NOT_FOUND)),
      params: TokenParams,
      success: AcceptedInvite,
    })
      .middleware(Authenticated)
      .annotateMerge(
        documented(
          "friends:add",
          "Makes the signed-in User and the link's owner Friends, and answers the inviter's Handle. Already being Friends is no error; accepting one's own link creates nothing."
        )
      )
  )
  .annotateMerge(
    OpenApi.annotations({
      description:
        "Friends and Invite links. Every endpoint needs a Session (401 without it, 403 without its Permission) except reading an Invite, which anyone holding the token may do.",
    })
  ) {}
