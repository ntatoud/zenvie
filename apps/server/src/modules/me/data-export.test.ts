import { DateTime, Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { DataExport } from "@zenvie/contracts/auth/data-export";

import {
  apiRequest,
  cookiesOf,
  PROFILE_PICTURE,
  setProfilePicture,
  signInRequest,
  signUpUser,
  TEST_PASSWORD,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser } from "#/modules/testing/index.ts";

const decodeExport = Schema.decodeUnknownSync(Schema.toCodecJson(DataExport));

const JsonObject = Schema.Record(Schema.String, Schema.Unknown);

/** The export as sent, every key kept, to see that no other field slips in. */
const decodeRawExport = Schema.decodeUnknownSync(
  Schema.Struct({
    sessions: Schema.Array(JsonObject),
    user: JsonObject,
  })
);

const decodeJsonObject = Schema.decodeUnknownSync(JsonObject);

const keysOf = (value: typeof JsonObject.Type) => Object.keys(value).toSorted();

const handler = testApp();

const exportRequest = (cookie: string | undefined, password: string) =>
  apiRequest("POST", "/me/export", cookie, { password });

/** The ids of `user`'s Sessions, as an export with their password lists them. */
const sessionIdsOf = async (user: TestUser) => {
  const response = await handler(exportRequest(user.cookie, TEST_PASSWORD));

  expect(response.status).toBe(200);

  return decodeExport(await response.json())
    .sessions.map(({ id }) => id)
    .toSorted();
};

const meStatus = async (cookie: string) => {
  const response = await handler(apiRequest("GET", "/me", cookie));

  return response.status;
};

describe("exporting one's data", () => {
  // Ivy signed up, then signed in a second time elsewhere: two Sessions.
  let ivy: TestUser;
  let otherSession = "";
  let response: Response;
  let body: unknown;

  beforeAll(async () => {
    ivy = await signUpUser(handler, "ivy", "Ivy Rose");
    otherSession = cookiesOf(
      await handler(
        signInRequest({ email: ivy.email, password: TEST_PASSWORD })
      )
    );
    response = await handler(exportRequest(ivy.cookie, TEST_PASSWORD));
    body = await response.json();
  });

  it("answers a JSON attachment named for the Handle and the day", () => {
    const exported = decodeExport(body);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/application\/json/u);
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="zenvie-export-ivy-${DateTime.formatIsoDateUtc(exported.exportedAt)}.json"`
    );
  });

  it("holds the format, its version, and when it was made", () => {
    expect(body).toMatchObject({ format: "zenvie-data-export", version: 1 });

    const { exportedAt } = decodeExport(body);
    const age = Date.now() - DateTime.toEpochMillis(exportedAt);

    expect(age).toBeGreaterThanOrEqual(0);
    expect(age).toBeLessThan(60_000);
  });

  it("holds the User's details", () => {
    const { user } = decodeExport(body);

    expect(user).toMatchObject({
      displayName: "Ivy Rose",
      email: "ivy@example.com",
      handle: "ivy",
      id: ivy.id,
      role: null,
    });
    expect(DateTime.toEpochMillis(user.signedUpAt)).toBeLessThanOrEqual(
      Date.now()
    );
  });

  it("holds each of the User's Sessions with their dates", () => {
    const { sessions } = decodeExport(body);

    expect(sessions).toHaveLength(2);

    for (const session of sessions) {
      const signedIn = DateTime.toEpochMillis(session.signedInAt);

      expect(DateTime.toEpochMillis(session.expiresAt)).toBeGreaterThan(
        signedIn
      );
      expect(DateTime.toEpochMillis(session.lastsUntil)).toBeGreaterThan(
        signedIn
      );
    }
  });

  it("says the User has no Profile picture", () => {
    expect(decodeExport(body).profilePicture).toBeNull();
  });

  it("holds no secret: only the fields a reader is told about", () => {
    const raw = decodeRawExport(body);

    expect(keysOf(decodeJsonObject(body))).toStrictEqual([
      "circles",
      "exportedAt",
      "format",
      "friends",
      "inviteLink",
      "profilePicture",
      "reservations",
      "secretWishes",
      "sessions",
      "user",
      "version",
      "wishlists",
    ]);
    expect(keysOf(raw.user)).toStrictEqual([
      "displayName",
      "email",
      "handle",
      "id",
      "role",
      "signedUpAt",
    ]);

    for (const session of raw.sessions) {
      expect(keysOf(session)).toStrictEqual([
        "expiresAt",
        "id",
        "lastsUntil",
        "signedInAt",
      ]);
    }

    expect(JSON.stringify(body)).not.toMatch(
      /password|digest|token|revision|record/iu
    );
  });

  it("leaves the User's Sessions as they were", async () => {
    const before = decodeExport(body)
      .sessions.map(({ id }) => id)
      .toSorted();

    await expect(sessionIdsOf(ivy)).resolves.toStrictEqual(before);
    expect(response.headers.getSetCookie()).toStrictEqual([]);
    await expect(
      Promise.all([meStatus(ivy.cookie), meStatus(otherSession)])
    ).resolves.toStrictEqual([200, 200]);
  });
});

describe("exporting one's data with a Profile picture", () => {
  let response: Response;
  let body: unknown;

  beforeAll(async () => {
    const pia = await signUpUser(handler, "pia");
    await setProfilePicture(handler, pia);
    response = await handler(exportRequest(pia.cookie, TEST_PASSWORD));
    body = await response.json();
  });

  it("holds the picture's WebP bytes as base64, with its media type", () => {
    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      profilePicture: {
        base64: Buffer.from(PROFILE_PICTURE).toString("base64"),
        mediaType: "image/webp",
      },
    });
    expect(decodeExport(body).profilePicture?.base64).toStrictEqual(
      PROFILE_PICTURE
    );
  });
});

describe("exporting one's data after removing the Profile picture", () => {
  it("says the User has no Profile picture", async () => {
    const rex = await signUpUser(handler, "rex");
    await setProfilePicture(handler, rex);

    const removed = await handler(
      apiRequest("DELETE", "/me/picture", rex.cookie)
    );

    const response = await handler(exportRequest(rex.cookie, TEST_PASSWORD));

    expect(removed.ok).toBeTruthy();
    expect(decodeExport(await response.json()).profilePicture).toBeNull();
  });
});

describe("exporting one's data with a wrong password", () => {
  let zed: TestUser;

  beforeAll(async () => {
    zed = await signUpUser(handler, "zed");
  });

  it("answers 403 WrongPassword and leaves the Sessions as they were", async () => {
    const before = await sessionIdsOf(zed);

    const response = await handler(
      exportRequest(zed.cookie, "not my password")
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "WrongPassword",
    });
    await expect(sessionIdsOf(zed)).resolves.toStrictEqual(before);
    await expect(meStatus(zed.cookie)).resolves.toBe(200);
  });
});

describe("exporting one's data, without a Session", () => {
  it("answers 401", async () => {
    const response = await handler(exportRequest(undefined, TEST_PASSWORD));

    expect(response.status).toBe(401);
  });
});
