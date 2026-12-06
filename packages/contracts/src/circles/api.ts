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
  Circle,
  CircleId,
  CircleInput,
  CircleLimitReached,
  CircleNameTaken,
  CircleNotFound,
  MAX_CIRCLES,
} from "#/circles/circle.ts";
import { Friend, FriendNotFound } from "#/friends/friend.ts";
import { HTTP_CONFLICT, HTTP_CREATED, HTTP_NOT_FOUND } from "#/http-status.ts";

const params = { id: CircleId };

const memberParams = { handle: Schema.String, id: CircleId };

const notFound = CircleNotFound.pipe(HttpApiSchema.status(HTTP_NOT_FOUND));

const friendNotFound = FriendNotFound.pipe(
  HttpApiSchema.status(HTTP_NOT_FOUND)
);

const nameTaken = CircleNameTaken.pipe(HttpApiSchema.status(HTTP_CONFLICT));

const limitReached = CircleLimitReached.pipe(
  HttpApiSchema.status(HTTP_CONFLICT)
);

export class CirclesApi extends HttpApiGroup.make("circles")
  .add(
    HttpApiEndpoint.get("list", "/circles", {
      success: Schema.Array(Circle),
    }).annotateMerge(
      documented(
        "circles:read",
        "The signed-in User's Circles, by name in any letter case, each with how many Friends it holds."
      )
    )
  )
  .add(
    HttpApiEndpoint.post("create", "/circles", {
      error: [nameTaken, limitReached],
      payload: CircleInput,
      success: Circle.pipe(HttpApiSchema.status(HTTP_CREATED)),
    }).annotateMerge(
      documented(
        "circles:create",
        `Creates an empty Circle. 409 when another of the caller's Circles holds the name in any letter case, or when they already hold ${MAX_CIRCLES}.`
      )
    )
  )
  .add(
    HttpApiEndpoint.put("rename", "/circles/:id/name", {
      error: [notFound, nameTaken],
      params,
      payload: CircleInput,
      success: Circle,
    }).annotateMerge(
      documented(
        "circles:update",
        "Renames the Circle. 409 when another of the caller's Circles holds the name in any letter case."
      )
    )
  )
  .add(
    HttpApiEndpoint.delete("delete", "/circles/:id", {
      error: notFound,
      params,
    }).annotateMerge(
      documented(
        "circles:delete",
        "Deletes the Circle and takes it out of every Audience: a Some left naming nobody becomes Only me. Its Friends stay the caller's Friends."
      )
    )
  )
  .add(
    HttpApiEndpoint.get("friends", "/circles/:id/friends", {
      error: notFound,
      params,
      success: Schema.Array(Friend),
    }).annotateMerge(
      documented(
        "circles:read",
        "The Friends in the Circle, by display name, each with the date they became Friends."
      )
    )
  )
  .add(
    HttpApiEndpoint.put("addFriend", "/circles/:id/friends/:handle", {
      error: [notFound, friendNotFound],
      params: memberParams,
    }).annotateMerge(
      documented(
        "circles:update",
        "Puts a Friend, by Handle in any letter case, in the Circle. A Friend already in it is no error. 404 when no User has that Handle or they are not a Friend."
      )
    )
  )
  .add(
    HttpApiEndpoint.delete("removeFriend", "/circles/:id/friends/:handle", {
      error: [notFound, friendNotFound],
      params: memberParams,
    }).annotateMerge(
      documented(
        "circles:update",
        "Takes a Friend, by Handle in any letter case, out of the Circle; they stay a Friend. A Friend not in it is no error. 404 when no User has that Handle or they are not a Friend."
      )
    )
  )
  .middleware(Authenticated)
  .annotateMerge(
    OpenApi.annotations({
      description:
        "The signed-in User's Circles: named sets of their Friends, private to them. An id that is not one of the caller's Circles answers 404, whoever owns it. A Friend can be in several Circles or none, and starts in none; ending a Friendship takes each out of the other's Circles. No endpoint tells a Friend which Circles they are in.",
    })
  ) {}
