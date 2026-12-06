import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { InviteLink } from "@zenvie/contracts/friends/friend";

import {
  apiRequest as request,
  cookiesOf,
  signUpRequest,
  testApp,
} from "#/modules/testing/index.ts";

const handler = testApp();

const decodeInviteLink = Schema.decodeUnknownSync(InviteLink);

let users = 0;

/** A new User, signed in: their Session cookie and Handle. */
const signedUp = async (handle?: string) => {
  users += 1;
  const chosen = handle ?? `handle_${users}`;

  const response = await handler(
    signUpRequest({
      displayName: "Ada Lovelace",
      email: `handle-${users}@example.com`,
      handle: chosen,
      password: "correct horse battery",
    })
  );

  expect(response.status).toBe(201);

  return { cookie: cookiesOf(response), handle: chosen };
};

const changeHandle = async (cookie: string | undefined, handle: string) =>
  await handler(request("PUT", "/me/handle", cookie, { handle }));

const handleOf = async (cookie: string) => {
  const me = await handler(request("GET", "/me", cookie));

  const { handle } = Schema.decodeUnknownSync(
    Schema.Struct({ handle: Schema.String })
  )(await me.json());

  return handle;
};

/** Makes `invitee` a Friend of `inviter`, through the inviter's Invite link; that link's token. */
const befriend = async (inviter: string, invitee: string) => {
  const link = await handler(request("GET", "/friends/invite-link", inviter));
  const { token } = decodeInviteLink(await link.json());

  const accepted = await handler(
    request("POST", `/invites/${token}/accept`, invitee)
  );

  expect(accepted.status).toBe(200);

  return token;
};

describe("/api/me/handle", () => {
  it("changes the Handle, trimmed and lowercased, and answers the User", async () => {
    const ada = await signedUp();

    const response = await changeHandle(ada.cookie, "  Ada_King ");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      handle: "ada_king",
      role: null,
    });
    await expect(handleOf(ada.cookie)).resolves.toBe("ada_king");
  });

  it("keeps the same Handle as a change that changes nothing", async () => {
    const ada = await signedUp();

    const response = await changeHandle(ada.cookie, ada.handle.toUpperCase());

    expect(response.status).toBe(200);
    await expect(handleOf(ada.cookie)).resolves.toBe(ada.handle);
  });

  describe("refused", () => {
    it.each([
      ["taken", "taken_one", "taken_one"],
      ["taken, in another letter case", "taken_two", "TAKEN_TWO"],
    ])(
      "answers 409 HandleAlreadyUsed to a Handle %s, and keeps the old one",
      async (_, held, asked) => {
        await signedUp(held);
        const ada = await signedUp();

        const response = await changeHandle(ada.cookie, asked);

        expect(response.status).toBe(409);
        await expect(response.json()).resolves.toStrictEqual({
          _tag: "HandleAlreadyUsed",
        });
        await expect(handleOf(ada.cookie)).resolves.toBe(ada.handle);
      }
    );

    it("answers 409 HandleAlreadyUsed to a reserved Handle, as to a taken one", async () => {
      const ada = await signedUp();

      const response = await changeHandle(ada.cookie, "Zenvie");

      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toStrictEqual({
        _tag: "HandleAlreadyUsed",
      });
    });

    it("answers 400 to a Handle that breaks Sign-up's rules", async () => {
      const ada = await signedUp();

      const response = await changeHandle(ada.cookie, "1ada");

      expect(response.status).toBe(400);
      await expect(handleOf(ada.cookie)).resolves.toBe(ada.handle);
    });

    it("answers 401 SignedOut without a Session", async () => {
      const response = await changeHandle(undefined, "ada_king");

      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toStrictEqual({
        _tag: "SignedOut",
      });
    });
  });

  it("gives a Handle to one of two Users racing for it, and 409 to the other", async () => {
    const ada = await signedUp();
    const grace = await signedUp();

    const responses = await Promise.all([
      changeHandle(ada.cookie, "raced_for"),
      changeHandle(grace.cookie, "raced_for"),
    ]);

    expect(
      responses.map(({ status }) => status).toSorted((a, b) => a - b)
    ).toStrictEqual([200, 409]);

    const handles = await Promise.all([
      handleOf(ada.cookie),
      handleOf(grace.cookie),
    ]);

    expect(handles.filter((handle) => handle === "raced_for")).toHaveLength(1);
  });

  describe("the old Handle", () => {
    it("is free for anyone at once", async () => {
      const ada = await signedUp();
      await changeHandle(ada.cookie, `${ada.handle}_new`);

      const grace = await signedUp();
      const taken = await changeHandle(grace.cookie, ada.handle);

      expect(taken.status).toBe(200);
      await expect(handleOf(grace.cookie)).resolves.toBe(ada.handle);
    });

    it("finds no Friend any more, while the new one does, and the Invite link still works", async () => {
      const ada = await signedUp();
      const grace = await signedUp();
      const token = await befriend(ada.cookie, grace.cookie);

      await changeHandle(ada.cookie, `${ada.handle}_new`);

      const old = await handler(
        request("GET", `/friends/${ada.handle}`, grace.cookie)
      );

      expect(old.status).toBe(404);

      const renamed = await handler(
        request("GET", `/friends/${ada.handle}_new`, grace.cookie)
      );

      expect(renamed.status).toBe(200);
      const invite = await handler(request("GET", `/invites/${token}`));
      expect(invite.status).toBe(200);
    });
  });
});
