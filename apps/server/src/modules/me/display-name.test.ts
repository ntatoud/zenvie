import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  bodyOf,
  callAs,
  signUpNext,
  statusOf,
  testApp,
} from "#/modules/testing/index.ts";

const handler = testApp();

const signedUp = async (displayName = "Ada Lovelace") =>
  await signUpNext(handler, "display_name", displayName);

const changeDisplayName = async (
  user: { cookie: string } | undefined,
  displayName: string
) => await callAs(handler, user, "PUT", "/me/display-name", { displayName });

const meOf = async (user: { cookie: string }) =>
  await bodyOf(
    Schema.Struct({ displayName: Schema.String }),
    callAs(handler, user, "GET", "/me")
  );

describe("/api/me/display-name", () => {
  it("changes the display name, trimmed, and answers the User", async () => {
    const ada = await signedUp();

    const response = await changeDisplayName(ada, "  Ada King ");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      displayName: "Ada King",
      role: null,
    });
    await expect(meOf(ada)).resolves.toMatchObject({
      displayName: "Ada King",
    });
  });

  it("changes only the caller's display name", async () => {
    const grace = await signedUp("Grace Hopper");
    const ada = await signedUp("Ada Lovelace");

    await changeDisplayName(ada, "Ada King");

    await expect(meOf(grace)).resolves.toMatchObject({
      displayName: "Grace Hopper",
    });
  });

  it("counts the display name in characters, as Sign-up does", async () => {
    const ada = await signedUp();

    await expect(
      statusOf(changeDisplayName(ada, "😀".repeat(50)))
    ).resolves.toBe(200);
  });

  describe("refused", () => {
    it.each([
      ["blank", "   "],
      ["over 50 characters", "a".repeat(51)],
    ])(
      "answers 400 to a display name %s, and keeps the old one",
      async (_, displayName) => {
        const ada = await signedUp();

        await expect(
          statusOf(changeDisplayName(ada, displayName))
        ).resolves.toBe(400);
        await expect(meOf(ada)).resolves.toMatchObject({
          displayName: "Ada Lovelace",
        });
      }
    );

    it("answers 401 SignedOut without a Session", async () => {
      const response = await changeDisplayName(undefined, "Ada King");

      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toStrictEqual({
        _tag: "SignedOut",
      });
    });
  });
});
