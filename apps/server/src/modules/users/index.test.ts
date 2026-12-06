import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { DEV_USERS } from "@zenvie/contracts/auth/dev-sign-in";
import { UserListItem } from "@zenvie/contracts/users/user-list-item";

import {
  cookiesOf,
  SeededDatabase,
  signInRequest,
  TEST_APP_URL,
  testApp,
} from "#/modules/testing/index.ts";

const decodeUsers = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(UserListItem))
);

const listUsers = (cookie?: string): Request =>
  new Request(`${TEST_APP_URL}/api/users`, {
    headers: cookie === undefined ? {} : { cookie },
  });

describe("/api/users", () => {
  const handler = testApp(SeededDatabase);

  const signedInAs = async (email: string): Promise<string> =>
    cookiesOf(await handler(signInRequest({ email })));

  it("lists every User to an Admin, with their display name, Handle and email", async () => {
    const response = await handler(
      listUsers(await signedInAs("admin@zenvie.dev"))
    );

    expect(response.status).toBe(200);
    const users = decodeUsers(await response.json());
    expect(
      users.map(({ displayName, email, handle }) => ({
        displayName,
        email,
        handle,
      }))
    ).toStrictEqual(
      DEV_USERS.map(({ displayName, email, handle }) => ({
        displayName,
        email,
        handle,
      }))
    );
    expect(new Set(users.map(({ id }) => id)).size).toBe(DEV_USERS.length);
  });

  it("answers 403 Forbidden to a User without a Role", async () => {
    const response = await handler(
      listUsers(await signedInAs("user@zenvie.dev"))
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "Forbidden",
    });
  });

  it("answers 401 SignedOut to a visitor", async () => {
    const response = await handler(listUsers());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "SignedOut",
    });
  });
});
