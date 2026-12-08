import { describe, expect, it } from "vite-plus/test";

import { FindableByName } from "@zenvie/contracts/me/findable-by-name";

import {
  bodyOf,
  callAs,
  signUpNext,
  statusOf,
  testApp,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

const handler = testApp();

const findableByNameOf = async (user: TestUser) =>
  await bodyOf(
    FindableByName,
    callAs(handler, user, "GET", "/me/findable-by-name")
  );

const setFindableByName = async (
  user: TestUser | undefined,
  findableByName: boolean | string
) =>
  await callAs(handler, user, "PUT", "/me/findable-by-name", {
    findableByName,
  });

describe("/api/me/findable-by-name", () => {
  it("is on for a new User", async () => {
    const ada = await signUpNext(handler, "findable");

    await expect(findableByNameOf(ada)).resolves.toStrictEqual({
      findableByName: true,
    });
  });

  it("turns off and on again, and answers the setting", async () => {
    const ada = await signUpNext(handler, "findable");

    await expect(
      bodyOf(FindableByName, setFindableByName(ada, false))
    ).resolves.toStrictEqual({ findableByName: false });
    await expect(findableByNameOf(ada)).resolves.toStrictEqual({
      findableByName: false,
    });

    await setFindableByName(ada, true);

    await expect(findableByNameOf(ada)).resolves.toStrictEqual({
      findableByName: true,
    });
  });

  it("changes only the caller's setting", async () => {
    const grace = await signUpNext(handler, "findable");
    const ada = await signUpNext(handler, "findable");

    await setFindableByName(ada, false);

    await expect(findableByNameOf(grace)).resolves.toStrictEqual({
      findableByName: true,
    });
  });

  it("refuses a value that is not a boolean", async () => {
    const ada = await signUpNext(handler, "findable");

    await expect(statusOf(setFindableByName(ada, "no"))).resolves.toBe(400);
  });

  it("needs a Session", async () => {
    await expect(
      statusOf(callAs(handler, undefined, "GET", "/me/findable-by-name"))
    ).resolves.toBe(401);
    await expect(statusOf(setFindableByName(undefined, false))).resolves.toBe(
      401
    );
  });
});
