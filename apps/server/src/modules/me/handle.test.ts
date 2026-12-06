import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import {
  befriendUsers,
  bodyOf,
  callAs,
  signUpNext,
  signUpUser,
  statusOf,
  tagOf,
  testApp,
} from "#/modules/testing/index.ts";

const handler = testApp();

const signedUp = async () => await signUpNext(handler, "handle");

const changeHandle = async (
  user: { cookie: string } | undefined,
  handle: string
) => await callAs(handler, user, "PUT", "/me/handle", { handle });

const handleOf = async (user: { cookie: string }) => {
  const me = await bodyOf(
    Schema.Struct({ handle: Schema.String }),
    callAs(handler, user, "GET", "/me")
  );

  return me.handle;
};

describe("/api/me/handle", () => {
  it("changes the Handle, trimmed and lowercased, and answers the User", async () => {
    const ada = await signedUp();

    const response = await changeHandle(ada, "  Ada_King ");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      handle: "ada_king",
      role: null,
    });
    await expect(handleOf(ada)).resolves.toBe("ada_king");
  });

  it("keeps the same Handle as a change that changes nothing", async () => {
    const ada = await signedUp();

    await expect(
      statusOf(changeHandle(ada, ada.handle.toUpperCase()))
    ).resolves.toBe(200);
    await expect(handleOf(ada)).resolves.toBe(ada.handle);
  });

  describe("refused", () => {
    it.each([
      ["taken", "taken_one", "taken_one"],
      ["taken, in another letter case", "taken_two", "TAKEN_TWO"],
    ])(
      "answers 409 HandleAlreadyUsed to a Handle %s, and keeps the old one",
      async (_, held, asked) => {
        await signUpUser(handler, held);
        const ada = await signedUp();

        const response = await changeHandle(ada, asked);

        expect(response.status).toBe(409);
        await expect(tagOf(response)).resolves.toBe("HandleAlreadyUsed");
        await expect(handleOf(ada)).resolves.toBe(ada.handle);
      }
    );

    it("answers 409 HandleAlreadyUsed to a reserved Handle, as to a taken one", async () => {
      const response = await changeHandle(await signedUp(), "Zenvie");

      expect(response.status).toBe(409);
      await expect(tagOf(response)).resolves.toBe("HandleAlreadyUsed");
    });

    it("answers 400 to a Handle that breaks Sign-up's rules", async () => {
      const ada = await signedUp();

      await expect(statusOf(changeHandle(ada, "1ada"))).resolves.toBe(400);
      await expect(handleOf(ada)).resolves.toBe(ada.handle);
    });

    it("answers 401 SignedOut without a Session", async () => {
      const response = await changeHandle(undefined, "ada_king");

      expect(response.status).toBe(401);
      await expect(tagOf(response)).resolves.toBe("SignedOut");
    });
  });

  it("gives a Handle to one of two Users racing for it, and 409 to the other", async () => {
    const ada = await signedUp();
    const grace = await signedUp();

    const statuses = await Promise.all([
      statusOf(changeHandle(ada, "raced_for")),
      statusOf(changeHandle(grace, "raced_for")),
    ]);

    expect(statuses.toSorted((a, b) => a - b)).toStrictEqual([200, 409]);

    const handles = await Promise.all([handleOf(ada), handleOf(grace)]);

    expect(handles.filter((handle) => handle === "raced_for")).toHaveLength(1);
  });

  describe("the old Handle", () => {
    it("is free for anyone at once", async () => {
      const ada = await signedUp();
      await changeHandle(ada, `${ada.handle}_new`);

      const grace = await signedUp();

      await expect(statusOf(changeHandle(grace, ada.handle))).resolves.toBe(
        200
      );
      await expect(handleOf(grace)).resolves.toBe(ada.handle);
    });

    it("finds no Friend any more, while the new one does, and the Invite link still works", async () => {
      const ada = await signedUp();
      const grace = await signedUp();
      await befriendUsers(handler, ada, grace);

      const { token } = await bodyOf(
        Schema.Struct({ token: Schema.String }),
        callAs(handler, ada, "GET", "/friends/invite-link")
      );

      await changeHandle(ada, `${ada.handle}_new`);

      await expect(
        statusOf(callAs(handler, grace, "GET", `/friends/${ada.handle}`))
      ).resolves.toBe(404);
      await expect(
        statusOf(callAs(handler, grace, "GET", `/friends/${ada.handle}_new`))
      ).resolves.toBe(200);
      await expect(
        statusOf(callAs(handler, undefined, "GET", `/invites/${token}`))
      ).resolves.toBe(200);
    });
  });
});
