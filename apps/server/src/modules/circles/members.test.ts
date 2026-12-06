import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Circle } from "@zenvie/contracts/circles/circle";
import { Friend } from "@zenvie/contracts/friends/friend";

import {
  apiRequest as request,
  befriendUsers,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser as User } from "#/modules/testing/index.ts";

const decodeCircle = Schema.decodeUnknownSync(Schema.toCodecJson(Circle));

const decodeCircles = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(Circle))
);

const decodeFriends = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(Friend))
);

const decodeTag = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

const NOBODY: User = { cookie: "", email: "", handle: "", id: "" };

const UNKNOWN_ID = "0190a0a0-0000-7000-8000-000000000000";

const handler = testApp();

let users = 0;

const signUp = async (): Promise<User> => {
  users += 1;

  return await signUpUser(
    handler,
    `member_${users}`,
    `Member ${String(users).padStart(2, "0")}`
  );
};

const befriend = async (inviter: User, invitee: User) => {
  await befriendUsers(handler, inviter, invitee);
};

const unfriend = async (user: User, friend: User) => {
  const response = await handler(
    request("DELETE", `/friends/${friend.handle}`, user.cookie)
  );

  expect(response.status).toBe(204);
};

const createCircle = async (owner: User, name: string) => {
  const response = await handler(
    request("POST", "/circles", owner.cookie, { name })
  );

  expect(response.status).toBe(201);

  return decodeCircle(await response.json());
};

const add = async (owner: User, circleId: string, handle: string) =>
  await handler(
    request("PUT", `/circles/${circleId}/friends/${handle}`, owner.cookie)
  );

const takeOut = async (owner: User, circleId: string, handle: string) =>
  await handler(
    request("DELETE", `/circles/${circleId}/friends/${handle}`, owner.cookie)
  );

const friendsOf = async (owner: User, circleId: string) =>
  await handler(request("GET", `/circles/${circleId}/friends`, owner.cookie));

/** The Handles of the Friends in the Circle, as its Owner reads them. */
const handlesIn = async (owner: User, circleId: string) => {
  const response = await friendsOf(owner, circleId);

  expect(response.status).toBe(200);

  return decodeFriends(await response.json()).map(({ handle }) => handle);
};

const countOf = async (owner: User, circleId: string) => {
  const response = await handler(request("GET", "/circles", owner.cookie));

  const circles = decodeCircles(await response.json());

  return circles.find(({ id }) => id === circleId)?.friendCount;
};

const tagOf = async (response: Response) =>
  decodeTag(await response.json())._tag;

describe("/api/circles/:id/friends", () => {
  describe("adding and removing Friends", () => {
    let owner = NOBODY;
    let first = NOBODY;
    let second = NOBODY;

    let family = decodeCircle({
      createdAt: new Date().toISOString(),
      friendCount: 0,
      id: UNKNOWN_ID,
      name: "",
    });

    let work = family;

    beforeAll(async () => {
      owner = await signUp();
      first = await signUp();
      second = await signUp();

      await befriend(owner, first);
      await befriend(second, owner);

      family = await createCircle(owner, "Family");
      work = await createCircle(owner, "Work");
    });

    it("lists no Friend in a new Circle: a new Friend starts in none", async () => {
      await expect(handlesIn(owner, family.id)).resolves.toStrictEqual([]);
    });

    it("adds Friends to a Circle and lists them by display name, each with the date they became Friends", async () => {
      const added = await Promise.all([
        add(owner, family.id, second.handle),
        add(owner, family.id, first.handle.toUpperCase()),
      ]);

      expect(added.map(({ status }) => status)).toStrictEqual([204, 204]);

      const response = await friendsOf(owner, family.id);
      const friends = decodeFriends(await response.json());

      expect(friends.map(({ handle }) => handle)).toStrictEqual([
        first.handle,
        second.handle,
      ]);
      expect(friends.map(({ id }) => id)).toStrictEqual([first.id, second.id]);
      await expect(countOf(owner, family.id)).resolves.toBe(2);
    });

    it("adds a Friend already in the Circle again with no error, and keeps them once", async () => {
      const again = await add(owner, family.id, first.handle);

      expect(again.status).toBe(204);
      await expect(countOf(owner, family.id)).resolves.toBe(2);
    });

    it("puts one Friend in several Circles", async () => {
      await expect(
        add(owner, work.id, first.handle).then(({ status }) => status)
      ).resolves.toBe(204);

      await expect(handlesIn(owner, work.id)).resolves.toStrictEqual([
        first.handle,
      ]);
      await expect(handlesIn(owner, family.id)).resolves.toContain(
        first.handle
      );
    });

    it("takes a Friend out of one Circle, who stays in the others and stays a Friend", async () => {
      const removed = await takeOut(owner, work.id, first.handle);

      expect(removed.status).toBe(204);
      await expect(handlesIn(owner, work.id)).resolves.toStrictEqual([]);
      await expect(handlesIn(owner, family.id)).resolves.toContain(
        first.handle
      );

      const friend = await handler(
        request("GET", `/friends/${first.handle}`, owner.cookie)
      );

      expect(friend.status).toBe(200);
    });

    it("takes out a Friend not in the Circle with no error", async () => {
      const removed = await takeOut(owner, work.id, second.handle);

      expect(removed.status).toBe(204);
    });

    it("answers 404 FriendNotFound for a User who is not a Friend, and adds no one", async () => {
      const stranger = await signUp();

      const added = await add(owner, family.id, stranger.handle);
      const removed = await takeOut(owner, family.id, stranger.handle);

      expect([added.status, removed.status]).toStrictEqual([404, 404]);
      await expect(tagOf(added)).resolves.toBe("FriendNotFound");
      await expect(tagOf(removed)).resolves.toBe("FriendNotFound");
      await expect(countOf(owner, family.id)).resolves.toBe(2);
    });

    it.each([
      ["a Handle no User holds", "nobody_here"],
      ["a Handle with a NUL", "nul\u0000handle"],
    ])("answers 404 FriendNotFound for %s", async (_case, handle) => {
      const response = await add(owner, family.id, encodeURIComponent(handle));

      expect(response.status).toBe(404);
      await expect(tagOf(response)).resolves.toBe("FriendNotFound");
    });

    it("answers 404 FriendNotFound for the Owner's own Handle", async () => {
      const response = await add(owner, family.id, owner.handle);

      expect(response.status).toBe(404);
      await expect(tagOf(response)).resolves.toBe("FriendNotFound");
    });

    it("answers 404 CircleNotFound for an id no Circle holds, and 400 for one that is not a UUID", async () => {
      const unknown = await add(owner, UNKNOWN_ID, first.handle);
      const listed = await friendsOf(owner, UNKNOWN_ID);
      const malformed = await add(owner, "not-a-uuid", first.handle);

      expect([unknown.status, listed.status, malformed.status]).toStrictEqual([
        404, 404, 400,
      ]);
      await expect(tagOf(unknown)).resolves.toBe("CircleNotFound");
      await expect(tagOf(listed)).resolves.toBe("CircleNotFound");
    });

    it("answers 401 without a Session", async () => {
      const responses = await Promise.all([
        handler(request("GET", `/circles/${family.id}/friends`)),
        handler(
          request("PUT", `/circles/${family.id}/friends/${first.handle}`)
        ),
        handler(
          request("DELETE", `/circles/${family.id}/friends/${first.handle}`)
        ),
      ]);

      expect(responses.map(({ status }) => status)).toStrictEqual([
        401, 401, 401,
      ]);
    });
  });

  describe("another User's Circle", () => {
    let owner = NOBODY;
    let friend = NOBODY;
    let circleId = UNKNOWN_ID;

    beforeAll(async () => {
      owner = await signUp();
      friend = await signUp();

      await befriend(owner, friend);
      const circle = await createCircle(owner, "Close friends");

      circleId = circle.id;
      await add(owner, circleId, friend.handle);
    });

    it("answers 404 CircleNotFound to anyone but its Owner, the Friend in it included, and changes nothing", async () => {
      const responses = await Promise.all([
        friendsOf(friend, circleId),
        add(friend, circleId, owner.handle),
        takeOut(friend, circleId, owner.handle),
      ]);

      expect(responses.map(({ status }) => status)).toStrictEqual([
        404, 404, 404,
      ]);
      await expect(Promise.all(responses.map(tagOf))).resolves.toStrictEqual([
        "CircleNotFound",
        "CircleNotFound",
        "CircleNotFound",
      ]);
      await expect(handlesIn(owner, circleId)).resolves.toStrictEqual([
        friend.handle,
      ]);
    });
  });

  describe("ending a Friendship", () => {
    it.each([
      ["the Owner ends it", "owner"],
      ["the Friend ends it", "friend"],
    ])(
      "takes each out of the other's Circles when %s, and Friends again start in none",
      async (_case, ender) => {
        const owner = await signUp();
        const friend = await signUp();
        const bystander = await signUp();

        await befriend(owner, friend);
        await befriend(owner, bystander);

        const ownersCircle = await createCircle(owner, "Owner's");
        const friendsCircle = await createCircle(friend, "Friend's");

        await add(owner, ownersCircle.id, friend.handle);
        await add(owner, ownersCircle.id, bystander.handle);
        await add(friend, friendsCircle.id, owner.handle);

        await (ender === "owner"
          ? unfriend(owner, friend)
          : unfriend(friend, owner));

        await expect(handlesIn(owner, ownersCircle.id)).resolves.toStrictEqual([
          bystander.handle,
        ]);
        await expect(
          handlesIn(friend, friendsCircle.id)
        ).resolves.toStrictEqual([]);

        await befriend(friend, owner);

        await expect(handlesIn(owner, ownersCircle.id)).resolves.toStrictEqual([
          bystander.handle,
        ]);
        await expect(
          handlesIn(friend, friendsCircle.id)
        ).resolves.toStrictEqual([]);
      }
    );
  });
});
