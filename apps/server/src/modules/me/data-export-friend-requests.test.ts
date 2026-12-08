import { DateTime, Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { DataExport } from "@zenvie/contracts/auth/data-export";

import {
  bodyOf,
  callAs,
  signUpUser,
  TEST_PASSWORD,
  testApp,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

const JsonObject = Schema.Record(Schema.String, Schema.Unknown);

const decodeRawRequests = Schema.decodeUnknownSync(
  Schema.Struct({
    friendRequests: Schema.Struct({
      received: Schema.Array(JsonObject),
      sent: Schema.Array(JsonObject),
    }),
  })
);

const handler = testApp();

const ask = async (from: TestUser, to: TestUser) => {
  const response = await callAs(
    handler,
    from,
    "POST",
    `/friend-requests/${to.handle}`
  );

  expect(response.ok, `${from.handle} asks ${to.handle}`).toBeTruthy();
};

const decline = async (by: TestUser, from: TestUser) => {
  const response = await callAs(
    handler,
    by,
    "POST",
    `/friend-requests/${from.handle}/decline`
  );

  expect(response.status, `${by.handle} declines`).toBe(204);
};

const exportResponse = async (user: TestUser) =>
  await callAs(handler, user, "POST", "/me/export", {
    password: TEST_PASSWORD,
  });

const exportOf = async (user: TestUser) =>
  await bodyOf(DataExport, exportResponse(user));

const namesOf = (
  requests: readonly { displayName: string; handle: string }[]
) => requests.map(({ displayName, handle }) => ({ displayName, handle }));

const keysOf = (value: typeof JsonObject.Type) => Object.keys(value).toSorted();

describe("exporting one's pending Friend requests", () => {
  let gil: TestUser;
  let hal: TestUser;
  let startedAt = 0;
  let exported: typeof DataExport.Type;
  let body: unknown;

  beforeAll(async () => {
    startedAt = Date.now();
    gil = await signUpUser(handler, "gilda", "Gil Moss");
    hal = await signUpUser(handler, "halden", "Hal Dorn");

    const [ida, jo, kit] = await Promise.all([
      signUpUser(handler, "idaline", "Ida Vale"),
      signUpUser(handler, "jordane", "Jo Reyes"),
      signUpUser(handler, "kitty", "Kit Ash"),
    ]);

    await ask(gil, hal);
    await ask(gil, ida);
    await decline(ida, gil);
    await ask(jo, gil);
    await ask(kit, gil);
    await decline(gil, kit);

    const response = await exportResponse(gil);

    body = await response.json();
    exported = Schema.decodeUnknownSync(Schema.toCodecJson(DataExport))(body);
  });

  it("lists the requests the User sent, a silently declined one as pending", () => {
    expect(namesOf(exported.friendRequests.sent)).toStrictEqual([
      { displayName: "Hal Dorn", handle: "halden" },
      { displayName: "Ida Vale", handle: "idaline" },
    ]);
  });

  it("lists the pending requests the User received, never one they declined", () => {
    expect(namesOf(exported.friendRequests.received)).toStrictEqual([
      { displayName: "Jo Reyes", handle: "jordane" },
    ]);
  });

  it("says when each request was sent", () => {
    const { received, sent } = exported.friendRequests;

    for (const { sentAt } of [...received, ...sent]) {
      expect(DateTime.toEpochMillis(sentAt)).toBeGreaterThanOrEqual(
        startedAt - 1000
      );
      expect(DateTime.toEpochMillis(sentAt)).toBeLessThanOrEqual(Date.now());
    }
  });

  it("holds nothing that tells a request was declined", () => {
    const { friendRequests } = decodeRawRequests(body);

    expect(
      [...friendRequests.received, ...friendRequests.sent].map(keysOf)
    ).toStrictEqual([
      ["displayName", "handle", "sentAt"],
      ["displayName", "handle", "sentAt"],
      ["displayName", "handle", "sentAt"],
    ]);
    expect(JSON.stringify(body)).not.toMatch(/declin/iu);
  });

  it("holds the request on the recipient's side while they have not answered it", async () => {
    const { friendRequests } = await exportOf(hal);

    expect(namesOf(friendRequests.received)).toStrictEqual([
      { displayName: "Gil Moss", handle: "gilda" },
    ]);
    expect(friendRequests.sent).toStrictEqual([]);
  });
});

describe("exporting one's data with no Friend request", () => {
  it("holds empty lists", async () => {
    const lone = await signUpUser(handler, "lonely");

    await expect(exportOf(lone)).resolves.toMatchObject({
      friendRequests: { received: [], sent: [] },
    });
  });
});
