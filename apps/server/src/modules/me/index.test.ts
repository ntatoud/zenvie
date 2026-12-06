import { Schema } from "effect";
import { OpenApi } from "effect/http-api";
import { describe, expect, it } from "vite-plus/test";

import { Api } from "@zenvie/contracts/api";
import { SignedUpUser } from "@zenvie/contracts/auth/sign-up";

import {
  cookiesOf,
  signUpRequest as signUp,
  TEST_APP_URL,
  testApp,
} from "#/modules/testing/index.ts";

const decodeUser = Schema.decodeUnknownSync(Schema.toCodecJson(SignedUpUser));

const PASSWORD = "correct horse battery";

const me = (cookie?: string): Request =>
  new Request(`${TEST_APP_URL}/api/me`, {
    headers: cookie === undefined ? {} : { cookie },
  });

describe("/api/me", () => {
  const handler = testApp();

  it("answers the User of the Session", async () => {
    const signedUp = await handler(
      signUp({
        displayName: "Ada Lovelace",
        email: "ada@example.com",
        handle: "ada",
        password: PASSWORD,
      })
    );

    const user = decodeUser(await signedUp.json());

    const response = await handler(me(cookiesOf(signedUp)));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual({
      displayName: "Ada Lovelace",
      email: "ada@example.com",
      handle: "ada",
      id: user.id,
      pictureHash: null,
      role: null,
    });
  });

  it("answers 401 SignedOut without a Session", async () => {
    const response = await handler(me());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "SignedOut",
    });
  });
});

describe("API docs", () => {
  it("show the signed-in User's endpoints in one group, under /api/me", () => {
    const methods = ["get", "put", "post", "delete", "patch"] as const;

    const aboutMe = Object.entries(OpenApi.fromApi(Api).paths)
      .flatMap(([path, item]) =>
        methods.flatMap((method) => {
          const operation = item[method];

          if (operation === undefined) {
            return [];
          }

          const { tags } = operation;

          const listed =
            tags.includes("me") || /^\/api\/(?:auth\/)?me(?:\/|$)/u.test(path);

          return listed ? [`${tags.join(",")} ${method} ${path}`] : [];
        })
      )
      .toSorted();

    expect(aboutMe).toStrictEqual([
      "me delete /api/me/picture",
      "me get /api/me",
      "me post /api/me/delete",
      "me post /api/me/export",
      "me put /api/me/display-name",
      "me put /api/me/handle",
      "me put /api/me/picture",
    ]);
  });
});
