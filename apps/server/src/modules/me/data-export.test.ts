import { DateTime, Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { DataExport } from "@zenvie/contracts/auth/data-export";

import {
  bodyOf,
  callAs,
  cookiesOf,
  setProfilePicture,
  signInRequest,
  signUpUser,
  statusOf,
  TEST_PASSWORD,
  testApp,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

const decodeExport = Schema.decodeUnknownSync(Schema.toCodecJson(DataExport));

const JsonObject = Schema.Record(Schema.String, Schema.Unknown);

const decodeRawExport = Schema.decodeUnknownSync(
  Schema.Struct({
    sessions: Schema.Array(JsonObject),
    user: JsonObject,
  })
);

const decodeJsonObject = Schema.decodeUnknownSync(JsonObject);

const keysOf = (value: typeof JsonObject.Type) => Object.keys(value).toSorted();

const handler = testApp();

const exportData = async (
  user: { cookie: string } | undefined,
  password: string
) => await callAs(handler, user, "POST", "/me/export", { password });

const sessionIdsOf = async (user: TestUser) => {
  const { sessions } = await bodyOf(
    DataExport,
    exportData(user, TEST_PASSWORD)
  );

  return sessions.map(({ id }) => id).toSorted();
};

const meStatus = async (cookie: string) =>
  await statusOf(callAs(handler, { cookie }, "GET", "/me"));

describe("exporting one's data", () => {
  let ivy: TestUser;
  let otherSession = "";
  let response: Response;
  let body: unknown;
  let exportRequestedAt = 0;
  let exportAnsweredAt = 0;

  beforeAll(async () => {
    ivy = await signUpUser(handler, "ivy", "Ivy Rose");
    otherSession = cookiesOf(
      await handler(
        signInRequest({ email: ivy.email, password: TEST_PASSWORD })
      )
    );
    exportRequestedAt = Date.now();
    response = await exportData(ivy, TEST_PASSWORD);
    exportAnsweredAt = Date.now();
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
    expect(body).toMatchObject({ format: "zenvie-data-export", version: 2 });

    const { exportedAt } = decodeExport(body);
    const made = DateTime.toEpochMillis(exportedAt);

    expect(made).toBeGreaterThanOrEqual(exportRequestedAt);
    expect(made).toBeLessThanOrEqual(exportAnsweredAt);
  });

  it("holds the User's details", () => {
    const { user } = decodeExport(body);

    expect(user).toMatchObject({
      displayName: "Ivy Rose",
      email: "ivy@example.com",
      findableByName: true,
      handle: "ivy",
      id: ivy.id,
      role: null,
    });
    expect(DateTime.toEpochMillis(user.signedUpAt)).toBeLessThanOrEqual(
      Date.now()
    );
  });

  it("holds Let others find me by name as the User left it", async () => {
    const hidden = await signUpUser(handler, "ivy_hidden");
    await callAs(handler, hidden, "PUT", "/me/findable-by-name", {
      findableByName: false,
    });

    const { user } = await bodyOf(
      DataExport,
      exportData(hidden, TEST_PASSWORD)
    );

    expect(user).toMatchObject({ findableByName: false });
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
      "contributions",
      "exportedAt",
      "format",
      "friendRequests",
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
      "findableByName",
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
  let pictureUrl: string;

  beforeAll(async () => {
    const pia = await signUpUser(handler, "pia");
    pictureUrl = await setProfilePicture(handler, pia);
    response = await exportData(pia, TEST_PASSWORD);
    body = await response.json();
  });

  it("holds the URL the picture loads from, with its media type", () => {
    expect(response.status).toBe(200);
    expect(decodeExport(body).profilePicture).toStrictEqual({
      mediaType: "image/webp",
      url: pictureUrl,
    });
  });
});

describe("exporting one's data after removing the Profile picture", () => {
  it("says the User has no Profile picture", async () => {
    const rex = await signUpUser(handler, "rex");
    await setProfilePicture(handler, rex);

    const removed = await callAs(handler, rex, "DELETE", "/me/picture");

    expect(removed.ok).toBeTruthy();

    const { profilePicture } = await bodyOf(
      DataExport,
      exportData(rex, TEST_PASSWORD)
    );

    expect(profilePicture).toBeNull();
  });
});

describe("exporting one's data with a wrong password", () => {
  let zed: TestUser;

  beforeAll(async () => {
    zed = await signUpUser(handler, "zed");
  });

  it("answers 403 WrongPassword and leaves the Sessions as they were", async () => {
    const before = await sessionIdsOf(zed);

    const response = await exportData(zed, "not my password");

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
    await expect(statusOf(exportData(undefined, TEST_PASSWORD))).resolves.toBe(
      401
    );
  });
});
