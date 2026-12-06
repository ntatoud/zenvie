import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Friend } from "@zenvie/contracts/friends/friend";

import {
  addWish,
  befriendUsers,
  bodyOf,
  callAs,
  cookiesOf,
  createWishlist,
  reservationSeenBy,
  SeededDatabase,
  signInRequest,
  signUpUser,
  statusOf,
  TEST_PASSWORD,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser } from "#/modules/testing/index.ts";

const handler = testApp();

const join = async (handle: string) => await signUpUser(handler, handle);

const deleteMe = async (
  app: typeof handler,
  user: { cookie: string } | undefined,
  password: string
) => await callAs(app, user, "POST", "/me/delete", { password });

const wishesOf = async (owner: TestUser, titles: readonly string[]) => {
  const { id } = await createWishlist(handler, owner);

  return await Promise.all(
    titles.map(async (title) => {
      const wish = await addWish(handler, owner, id, { title });

      return wish.id;
    })
  );
};

const reserveWish = async (reserver: TestUser, wishId: string) => {
  await callAs(handler, reserver, "POST", `/wishes/${wishId}/reservation`, {
    comment: null,
  });
};

const friendHandlesOf = async (member: TestUser) => {
  const friends = await bodyOf(
    Schema.Array(Friend),
    callAs(handler, member, "GET", "/friends")
  );

  return friends.map(({ handle }) => handle);
};

const meStatus = async (user: { cookie: string }) =>
  await statusOf(callAs(handler, user, "GET", "/me"));

describe("deleting oneself with a wrong password", () => {
  let zoe: TestUser;

  beforeAll(async () => {
    zoe = await join("zoe");
  });

  it("answers 403 WrongPassword and changes nothing", async () => {
    const response = await deleteMe(handler, zoe, "not my password");

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      _tag: "WrongPassword",
    });

    await expect(meStatus(zoe)).resolves.toBe(200);
    await expect(
      statusOf(
        handler(signInRequest({ email: zoe.email, password: TEST_PASSWORD }))
      )
    ).resolves.toBe(200);
  });

  it("answers 400 to an empty password", async () => {
    await expect(statusOf(deleteMe(handler, zoe, ""))).resolves.toBe(400);
    await expect(meStatus(zoe)).resolves.toBe(200);
  });
});

describe("once Ann deletes herself", () => {
  // Ann and Ben are Friends, Ben and Cal too. Ann reserved Ben's bike, Ben
  // reserved Ann's mug, Cal reserved Ben's kite.
  let ann: TestUser;
  let ben: TestUser;
  let cal: TestUser;
  let bike = "";
  let kite = "";
  let otherSession = "";
  let deleted: Response;

  beforeAll(async () => {
    ann = await join("ann");
    ben = await join("ben");
    cal = await join("cal");
    await befriendUsers(handler, ann, ben);
    await befriendUsers(handler, ben, cal);

    [bike = "", kite = ""] = await wishesOf(ben, ["A bike", "A kite"]);
    const [mug = ""] = await wishesOf(ann, ["A mug"]);

    await reserveWish(ann, bike);
    await reserveWish(ben, mug);
    await reserveWish(cal, kite);

    otherSession = cookiesOf(
      await handler(
        signInRequest({ email: ann.email, password: TEST_PASSWORD })
      )
    );

    deleted = await deleteMe(handler, ann, TEST_PASSWORD);
  });

  it("answers 204 and clears the Session cookie", () => {
    expect(deleted.status).toBe(204);
    expect(deleted.headers.getSetCookie().join("\n")).toMatch(/Max-Age=0/u);
  });

  it("ends every one of her Sessions", async () => {
    const statuses = await Promise.all(
      [ann.cookie, otherSession].map(
        async (cookie) => await meStatus({ cookie })
      )
    );

    expect(statuses).toStrictEqual([401, 401]);
  });

  it("refuses her email and password at Sign-in", async () => {
    await expect(
      statusOf(
        handler(signInRequest({ email: ann.email, password: TEST_PASSWORD }))
      )
    ).resolves.not.toBe(200);
  });

  it("ends her Friendships", async () => {
    await expect(friendHandlesOf(ben)).resolves.toStrictEqual(["cal"]);
    await expect(
      statusOf(callAs(handler, ben, "GET", `/friends/${ann.handle}`))
    ).resolves.toBe(404);
  });

  it("cancels her Reservations on her Friends' Wishes, and keeps others'", async () => {
    await expect(
      reservationSeenBy(handler, cal, ben.handle, bike)
    ).resolves.toBeNull();
    await expect(
      reservationSeenBy(handler, cal, ben.handle, kite)
    ).resolves.toMatchObject({
      reserver: { id: cal.id },
    });
  });

  it("deletes her Wishlists with the Reservations on them, leaving no trace", async () => {
    const reserved = await callAs(handler, ben, "GET", "/reservations");

    expect(reserved.status).toBe(200);
    await expect(reserved.json()).resolves.toStrictEqual([]);
  });

  it("frees her Handle and her email", async () => {
    const again = await join("ann");

    expect(again.id).not.toBe(ann.id);
    expect(again.handle).toBe(ann.handle);
  });
});

describe("deleting oneself, without a Session", () => {
  it("answers 401", async () => {
    await expect(
      statusOf(deleteMe(handler, undefined, TEST_PASSWORD))
    ).resolves.toBe(401);
  });
});

const seededHandler = testApp(SeededDatabase);

describe("an Admin deleting themselves", () => {
  it("deletes the last Admin like any User", async () => {
    const signedIn = await seededHandler(
      signInRequest({ email: "admin@zenvie.dev" })
    );

    const response = await deleteMe(
      seededHandler,
      { cookie: cookiesOf(signedIn) },
      "zenvie-dev-password"
    );

    expect(response.status).toBe(204);
    await expect(
      statusOf(seededHandler(signInRequest({ email: "admin@zenvie.dev" })))
    ).resolves.not.toBe(200);
  });
});
