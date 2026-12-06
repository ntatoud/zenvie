import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Circle } from "@zenvie/contracts/circles/circle";

import {
  befriendUsers,
  bodyOf,
  callAs,
  createCircle as createCircleAs,
  signUpNext,
  statusOf,
  tagOf,
  testApp,
} from "#/modules/testing/index.ts";
import type { TestUser as User } from "#/modules/testing/index.ts";

const handler = testApp();

const signUp = async () => await signUpNext(handler, "circle_owner");

const list = async (owner: User) =>
  await bodyOf(Schema.Array(Circle), callAs(handler, owner, "GET", "/circles"));

const create = async (owner: User, name: string) =>
  await callAs(handler, owner, "POST", "/circles", { name });

const createCircle = async (owner: User, name: string) =>
  await createCircleAs(handler, owner, name);

const rename = async (owner: User, id: string, name: string) =>
  await callAs(handler, owner, "PUT", `/circles/${id}/name`, { name });

const remove = async (owner: User, id: string) =>
  await callAs(handler, owner, "DELETE", `/circles/${id}`);

const namesOf = async (owner: User) => {
  const circles = await list(owner);

  return circles.map(({ name }) => name);
};

const byNumber = (left: number, right: number) => left - right;

/** The statuses of two requests sent together, in ascending order. */
const racedStatuses = async (...responses: Promise<Response>[]) => {
  const statuses = await Promise.all(responses.map(statusOf));

  return statuses.toSorted(byNumber);
};

const NOBODY: User = { cookie: "", email: "", handle: "", id: "" };

const UNKNOWN_ID = "0190a0a0-0000-7000-8000-000000000000";

describe("/api/circles", () => {
  describe("GET and POST /api/circles", () => {
    let owner: User = NOBODY;

    beforeAll(async () => {
      owner = await signUp();
    });

    it("lists no Circle for a new User", async () => {
      await expect(list(owner)).resolves.toStrictEqual([]);
    });

    it("creates an empty Circle with the name trimmed, and lists it", async () => {
      const circle = await createCircle(owner, "  Family  ");

      expect(circle).toMatchObject({ friendCount: 0, name: "Family" });
      await expect(list(owner)).resolves.toStrictEqual([circle]);
    });

    it("lists the Circles by name in any letter case", async () => {
      const other = await signUp();

      await createCircle(other, "colleagues");
      await createCircle(other, "Book club");
      await createCircle(other, "Family");

      await expect(namesOf(other)).resolves.toStrictEqual([
        "Book club",
        "colleagues",
        "Family",
      ]);
    });

    it.each([
      ["an empty name", ""],
      ["a name of spaces only", "   "],
      ["a name of 51 characters", "x".repeat(51)],
      ["a name with a NUL", "Fam\u0000ily"],
    ])("refuses %s with 400", async (_case, name) => {
      await expect(statusOf(create(owner, name))).resolves.toBe(400);
    });

    it("accepts a name of 50 characters", async () => {
      const circle = await createCircle(owner, "y".repeat(50));

      expect(circle.name).toHaveLength(50);
    });

    it("refuses a name another of the Owner's Circles holds, in any letter case, with 409", async () => {
      await createCircle(owner, "Neighbours");

      const response = await create(owner, " NEIGHBOURS ");

      expect(response.status).toBe(409);
      await expect(tagOf(response)).resolves.toBe("CircleNameTaken");
    });

    it("lets two Owners hold a Circle of the same name", async () => {
      const other = await signUp();

      await expect(statusOf(create(other, "Family"))).resolves.toBe(201);
    });

    it("creates one Circle of two that race for one name, and refuses the other with 409", async () => {
      await expect(
        racedStatuses(create(owner, "Climbing"), create(owner, "climbing"))
      ).resolves.toStrictEqual([201, 409]);

      const names = await namesOf(owner);

      expect(
        names.filter((name) => name.toLowerCase() === "climbing")
      ).toHaveLength(1);
    });

    it("answers 401 without a Session", async () => {
      await expect(
        statusOf(callAs(handler, undefined, "GET", "/circles"))
      ).resolves.toBe(401);
      await expect(
        statusOf(
          callAs(handler, undefined, "POST", "/circles", { name: "Family" })
        )
      ).resolves.toBe(401);
    });
  });

  describe("20 Circles per Owner", () => {
    let owner: User = NOBODY;

    beforeAll(async () => {
      owner = await signUp();

      // Each create locks the Owner, so they run one after the other.
      await Promise.all(
        Array.from(
          { length: 19 },
          async (_, index) => await createCircle(owner, `Circle ${index + 1}`)
        )
      );
    });

    it("creates the 20th of two that race, and refuses the other with 409", async () => {
      await expect(
        racedStatuses(create(owner, "Twentieth"), create(owner, "Twenty-first"))
      ).resolves.toStrictEqual([201, 409]);
      await expect(list(owner)).resolves.toHaveLength(20);
    });

    it("refuses a 21st with 409 CircleLimitReached", async () => {
      const response = await create(owner, "One too many");

      expect(response.status).toBe(409);
      await expect(tagOf(response)).resolves.toBe("CircleLimitReached");
    });

    it("creates one again once a Circle is deleted", async () => {
      const [first] = await list(owner);

      await expect(
        statusOf(remove(owner, first?.id ?? UNKNOWN_ID))
      ).resolves.toBe(204);
      await createCircle(owner, "In its place");
    });
  });

  describe("PUT /api/circles/:id/name", () => {
    let owner: User = NOBODY;

    beforeAll(async () => {
      owner = await signUp();
    });

    it("renames the Circle, the name trimmed", async () => {
      const circle = await createCircle(owner, "Famly");

      const renamed = await bodyOf(
        Circle,
        rename(owner, circle.id, "  Family ")
      );

      expect(renamed.id).toBe(circle.id);
      expect(renamed.name).toBe("Family");
      await expect(namesOf(owner)).resolves.toStrictEqual(["Family"]);
    });

    it("changes only the letter case of the Circle's own name", async () => {
      const circle = await createCircle(owner, "work");

      await expect(statusOf(rename(owner, circle.id, "Work"))).resolves.toBe(
        200
      );
    });

    it("refuses the name of another of the Owner's Circles, in any letter case, with 409", async () => {
      const circle = await createCircle(owner, "Old friends");

      const response = await rename(owner, circle.id, "FAMILY");

      expect(response.status).toBe(409);
      await expect(tagOf(response)).resolves.toBe("CircleNameTaken");
    });

    it("renames one Circle of two that race for one name, and refuses the other with 409", async () => {
      const first = await createCircle(owner, "First");
      const second = await createCircle(owner, "Second");

      await expect(
        racedStatuses(
          rename(owner, first.id, "Same"),
          rename(owner, second.id, "same")
        )
      ).resolves.toStrictEqual([200, 409]);
    });

    it.each([
      ["an empty name", ""],
      ["a name of 51 characters", "x".repeat(51)],
    ])("refuses %s with 400", async (_case, name) => {
      const circle = await createCircle(owner, `For ${name.length}`);

      await expect(statusOf(rename(owner, circle.id, name))).resolves.toBe(400);
    });

    it("answers 404 for an id no Circle holds, and 400 for one that is not a UUID", async () => {
      const unknown = await rename(owner, UNKNOWN_ID, "Anything");

      expect(unknown.status).toBe(404);
      await expect(tagOf(unknown)).resolves.toBe("CircleNotFound");
      await expect(
        statusOf(rename(owner, "not-a-uuid", "Anything"))
      ).resolves.toBe(400);
    });
  });

  describe("DELETE /api/circles/:id", () => {
    let owner: User = NOBODY;

    beforeAll(async () => {
      owner = await signUp();
    });

    it("deletes the Circle, which frees its name", async () => {
      const circle = await createCircle(owner, "Family");

      await expect(statusOf(remove(owner, circle.id))).resolves.toBe(204);
      await expect(list(owner)).resolves.toStrictEqual([]);
      await createCircle(owner, "family");
    });

    it("answers 404 for a Circle already deleted", async () => {
      const circle = await createCircle(owner, "Gone");

      await remove(owner, circle.id);
      const again = await remove(owner, circle.id);

      expect(again.status).toBe(404);
      await expect(tagOf(again)).resolves.toBe("CircleNotFound");
    });
  });

  describe("A Circle and its Friends", () => {
    let owner: User = NOBODY;
    let friend: User = NOBODY;
    let circleId = "";

    beforeAll(async () => {
      owner = await signUp();
      friend = await signUp();
      const other = await signUp();

      await befriendUsers(handler, owner, friend);
      await befriendUsers(handler, owner, other);

      ({ id: circleId } = await createCircle(owner, "Secret Santa"));

      await Promise.all(
        [friend, other].map(
          async (member) =>
            await callAs(
              handler,
              owner,
              "PUT",
              `/circles/${circleId}/friends/${member.handle}`
            )
        )
      );
    });

    it("lists each Circle with how many Friends it holds", async () => {
      const empty = await createCircle(owner, "Nobody yet");

      const circles = await list(owner);

      const counts = circles.map(({ friendCount, name }) => ({
        friendCount,
        name,
      }));

      expect(counts).toStrictEqual([
        { friendCount: 0, name: empty.name },
        { friendCount: 2, name: "Secret Santa" },
      ]);
    });

    it("returns the count on a rename too", async () => {
      const renamed = await bodyOf(
        Circle,
        rename(owner, circleId, "Secret Santa")
      );

      expect(renamed.friendCount).toBe(2);
    });

    it("lists none of the Owner's Circles to a Friend in one", async () => {
      await expect(list(friend)).resolves.toStrictEqual([]);
    });

    it("answers a Friend's rename and delete of the Owner's Circle with 404, as for an id no Circle holds", async () => {
      const renamed = await rename(friend, circleId, "Mine now");
      const deleted = await remove(friend, circleId);

      expect([renamed.status, deleted.status]).toStrictEqual([404, 404]);
      await expect(tagOf(renamed)).resolves.toBe("CircleNotFound");
      await expect(tagOf(deleted)).resolves.toBe("CircleNotFound");
      await expect(namesOf(owner)).resolves.toContain("Secret Santa");
    });

    it("names no Circle in what a Friend reads of the Owner", async () => {
      const friends = await callAs(handler, friend, "GET", "/friends");

      expect(friends.status).toBe(200);
      await expect(friends.text()).resolves.not.toContain("Secret Santa");
    });

    it("keeps the Friends when their Circle is deleted", async () => {
      await expect(statusOf(remove(owner, circleId))).resolves.toBe(204);

      const friends = await bodyOf(
        Schema.Array(Schema.Unknown),
        callAs(handler, owner, "GET", "/friends")
      );

      expect(friends).toHaveLength(2);
    });
  });
});
