import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { DEV_USERS } from "@zenvie/contracts/auth/dev-sign-in";
import { UserListItem } from "@zenvie/contracts/users/user-list-item";

import {
  bodyOf,
  callAs,
  cookiesOf,
  SeededDatabase,
  signInRequest,
  tagOf,
  testApp,
} from "#/modules/testing/index.ts";

const identity = ({
  displayName,
  email,
  handle,
}: {
  displayName: string;
  email: string;
  handle: string;
}) => ({ displayName, email, handle });

describe("/api/users", () => {
  const handler = testApp(SeededDatabase);

  const listUsersAs = async (email?: string) => {
    if (email === undefined) {
      return await callAs(handler, undefined, "GET", "/users");
    }

    const cookie = cookiesOf(await handler(signInRequest({ email })));

    return await callAs(handler, { cookie }, "GET", "/users");
  };

  it("lists every User to an Admin, with their display name, Handle and email", async () => {
    const users = await bodyOf(
      Schema.Array(UserListItem),
      listUsersAs("admin@zenvie.dev")
    );

    expect(users.map(identity)).toStrictEqual(DEV_USERS.map(identity));
    expect(new Set(users.map(({ id }) => id)).size).toBe(DEV_USERS.length);
  });

  it.each([
    [
      "answers 403 Forbidden to a User without a Role",
      "user@zenvie.dev",
      403,
      "Forbidden",
    ],
    ["answers 401 SignedOut to a visitor", undefined, 401, "SignedOut"],
  ])("%s", async (_case, email, status, tag) => {
    const response = await listUsersAs(email);

    expect(response.status).toBe(status);
    await expect(tagOf(response)).resolves.toBe(tag);
  });
});
