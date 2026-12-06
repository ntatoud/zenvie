import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Circle } from "@zenvie/contracts/circles/circle";
import { Friend } from "@zenvie/contracts/friends/friend";

import {
  befriendUsers,
  bodyOf,
  callAs,
  createCircle,
  signUpNext,
  statusOf,
  tagOf,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser as User } from "#/modules/testing/index.ts";

const NOBODY: User = { cookie: "", email: "", handle: "", id: "" };

const UNKNOWN_ID = "0190a0a0-0000-7000-8000-000000000000";

const handler = testApp();

const signUp = async () => await signUpNext(handler, "member");

const unfriend = async (user: User, friend: User) => {
  await expect(
    statusOf(callAs(handler, user, "DELETE", `/friends/${friend.handle}`))
  ).resolves.toBe(204);
};

const circleOf = async (owner: User, name: string) =>
  await createCircle(handler, owner, name);

const add = async (owner: User, circleId: string, handle: string) =>
  await callAs(handler, owner, "PUT", `/circles/${circleId}/friends/${handle}`);

const takeOut = async (owner: User, circleId: string, handle: string) =>
  await callAs(
    handler,
    owner,
    "DELETE",
    `/circles/${circleId}/friends/${handle}`
  );

const friendsOf = async (owner: User, circleId: string) =>
  await callAs(handler, owner, "GET", `/circles/${circleId}/friends`);

/** The Friends in the Circle, as its Owner reads them. */
const friendsIn = async (owner: User, circleId: string) =>
  await bodyOf(Schema.Array(Friend), friendsOf(owner, circleId));

/** The Handles of the Friends in the Circle, as its Owner reads them. */
const handlesIn = async (owner: User, circleId: string) => {
  const friends = await friendsIn(owner, circleId);

  return friends.map(({ handle }) => handle);
};

const countOf = async (owner: User, circleId: string) => {
  const circles = await bodyOf(
    Schema.Array(Circle),
    callAs(handler, owner, "GET", "/circles")
  );

  return circles.find(({ id }) => id === circleId)?.friendCount;
};

describe("/api/circles/:id/friends", () => {
  describe("adding and removing Friends", () => {
    let owner = NOBODY;
    let first = NOBODY;
    let second = NOBODY;
    let family = "";
    let work = "";

    beforeAll(async () => {
      owner = await signUp();
      first = await signUp();
      second = await signUp();

      await befriendUsers(handler, owner, first);
      await befriendUsers(handler, second, owner);

      ({ id: family } = await circleOf(owner, "Family"));
      ({ id: work } = await circleOf(owner, "Work"));
    });

    it("lists no Friend in a new Circle: a new Friend starts in none", async () => {
      await expect(handlesIn(owner, family)).resolves.toStrictEqual([]);
    });

    it("adds Friends to a Circle and lists them by display name, each with the date they became Friends", async () => {
      const added = await Promise.all([
        statusOf(add(owner, family, second.handle)),
        statusOf(add(owner, family, first.handle.toUpperCase())),
      ]);

      expect(added).toStrictEqual([204, 204]);

      const friends = await friendsIn(owner, family);

      expect(friends.map(({ handle }) => handle)).toStrictEqual([
        first.handle,
        second.handle,
      ]);
      expect(friends.map(({ id }) => id)).toStrictEqual([first.id, second.id]);
      await expect(countOf(owner, family)).resolves.toBe(2);
    });

    it("adds a Friend already in the Circle again with no error, and keeps them once", async () => {
      await expect(statusOf(add(owner, family, first.handle))).resolves.toBe(
        204
      );
      await expect(countOf(owner, family)).resolves.toBe(2);
    });

    it("puts one Friend in several Circles", async () => {
      await expect(statusOf(add(owner, work, first.handle))).resolves.toBe(204);

      await expect(handlesIn(owner, work)).resolves.toStrictEqual([
        first.handle,
      ]);
      await expect(handlesIn(owner, family)).resolves.toContain(first.handle);
    });

    it("takes a Friend out of one Circle, who stays in the others and stays a Friend", async () => {
      await expect(statusOf(takeOut(owner, work, first.handle))).resolves.toBe(
        204
      );
      await expect(handlesIn(owner, work)).resolves.toStrictEqual([]);
      await expect(handlesIn(owner, family)).resolves.toContain(first.handle);
      await expect(
        statusOf(callAs(handler, owner, "GET", `/friends/${first.handle}`))
      ).resolves.toBe(200);
    });

    it("takes out a Friend not in the Circle with no error", async () => {
      await expect(statusOf(takeOut(owner, work, second.handle))).resolves.toBe(
        204
      );
    });

    it("answers 404 FriendNotFound for a User who is not a Friend, and adds no one", async () => {
      const stranger = await signUp();

      const added = await add(owner, family, stranger.handle);
      const removed = await takeOut(owner, family, stranger.handle);

      expect([added.status, removed.status]).toStrictEqual([404, 404]);
      await expect(tagOf(added)).resolves.toBe("FriendNotFound");
      await expect(tagOf(removed)).resolves.toBe("FriendNotFound");
      await expect(countOf(owner, family)).resolves.toBe(2);
    });

    it.each([
      ["a Handle no User holds", "nobody_here"],
      ["a Handle with a NUL", "nul\u0000handle"],
    ])("answers 404 FriendNotFound for %s", async (_case, handle) => {
      const response = await add(owner, family, encodeURIComponent(handle));

      expect(response.status).toBe(404);
      await expect(tagOf(response)).resolves.toBe("FriendNotFound");
    });

    it("answers 404 FriendNotFound for the Owner's own Handle", async () => {
      const response = await add(owner, family, owner.handle);

      expect(response.status).toBe(404);
      await expect(tagOf(response)).resolves.toBe("FriendNotFound");
    });

    it("answers 404 CircleNotFound for an id no Circle holds, and 400 for one that is not a UUID", async () => {
      const unknown = await add(owner, UNKNOWN_ID, first.handle);
      const listed = await friendsOf(owner, UNKNOWN_ID);

      expect([unknown.status, listed.status]).toStrictEqual([404, 404]);
      await expect(tagOf(unknown)).resolves.toBe("CircleNotFound");
      await expect(tagOf(listed)).resolves.toBe("CircleNotFound");
      await expect(
        statusOf(add(owner, "not-a-uuid", first.handle))
      ).resolves.toBe(400);
    });

    it("answers 401 without a Session", async () => {
      const statuses = await Promise.all(
        [
          ["GET", `/circles/${family}/friends`],
          ["PUT", `/circles/${family}/friends/${first.handle}`],
          ["DELETE", `/circles/${family}/friends/${first.handle}`],
        ].map(
          async ([method = "", path = ""]) =>
            await statusOf(callAs(handler, undefined, method, path))
        )
      );

      expect(statuses).toStrictEqual([401, 401, 401]);
    });
  });

  describe("another User's Circle", () => {
    let owner = NOBODY;
    let friend = NOBODY;
    let circleId = UNKNOWN_ID;

    beforeAll(async () => {
      owner = await signUp();
      friend = await signUp();

      await befriendUsers(handler, owner, friend);
      ({ id: circleId } = await circleOf(owner, "Close friends"));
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

        await befriendUsers(handler, owner, friend);
        await befriendUsers(handler, owner, bystander);

        const ownersCircle = await circleOf(owner, "Owner's");
        const friendsCircle = await circleOf(friend, "Friend's");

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

        await befriendUsers(handler, friend, owner);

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
