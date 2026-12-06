import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api";

import { Authenticated } from "#/auth/authenticated.ts";
import { documented } from "#/auth/permissions.ts";
import { UserListItem } from "#/users/user-list-item.ts";

export class UsersApi extends HttpApiGroup.make("users")
  .add(
    HttpApiEndpoint.get("list", "/users", {
      success: Schema.Array(UserListItem),
    }).annotateMerge(
      documented(
        "users:list",
        "Every User, oldest first. For an Admin: 401 without a Session; 403 without the `users:list` Permission."
      )
    )
  )
  .middleware(Authenticated)
  .annotateMerge(
    OpenApi.annotations({
      description:
        "Users: the list of them, and a User's Profile picture. Each endpoint says who may call it.",
    })
  ) {}
