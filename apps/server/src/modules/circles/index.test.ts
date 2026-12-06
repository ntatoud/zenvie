import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { Circle } from "@zenvie/contracts/circles/circle";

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

const decodeTag = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

const handler = testApp();

let users = 0;

const signUp = async (): Promise<User> => {
  users += 1;

  return await signUpUser(handler, `circle_owner_${users}`, `Owner ${users}`);
};

const list = async (owner: User) => {
  const response = await handler(request("GET", "/circles", owner.cookie));

  expect(response.status).toBe(200);

  return decodeCircles(await response.json());
};

const create = async (owner: User, name: string) =>
  await handler(request("POST", "/circles", owner.cookie, { name }));

const createCircle = async (owner: User, name: string) => {
  const response = await create(owner, name);

  expect(response.status).toBe(201);

  return decodeCircle(await response.json());
};

const rename = async (owner: User, id: string, name: string) =>
  await handler(request("PUT", `/circles/${id}/name`, owner.cookie, { name }));

const remove = async (owner: User, id: string) =>
  await handler(request("DELETE", `/circles/${id}`, owner.cookie));

const tagOf = async (response: Response) =>
  decodeTag(await response.json())._tag;

const namesOf = async (owner: User) => {
  const circles = await list(owner);

  return circles.map(({ name }) => name);
};

const statusOf = async (response: Promise<Response>) => {
  const { status } = await response;

  return status;
};

const byNumber = (left: number, right: number) => left - right;

const addMember = async (owner: User, circleId: string, friend: User) => {
  const response = await handler(
    request(
      "PUT",
      `/circles/${circleId}/friends/${friend.handle}`,
      owner.cookie
    )
  );

  expect(response.status).toBe(204);
};

const befriend = async (inviter: User, invitee: User) => {
  await befriendUsers(handler, inviter, invitee);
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
      const response = await create(owner, name);

      expect(response.status).toBe(400);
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
      const [first, second] = await Promise.all([
        create(owner, "Climbing"),
        create(owner, "climbing"),
      ]);

      expect([first.status, second.status].toSorted(byNumber)).toStrictEqual([
        201, 409,
      ]);

      const names = await namesOf(owner);

      expect(
        names.filter((name) => name.toLowerCase() === "climbing")
      ).toHaveLength(1);
    });

    it("answers 401 without a Session", async () => {
      const listed = await handler(request("GET", "/circles"));

      const created = await handler(
        request("POST", "/circles", undefined, { name: "Family" })
      );

      expect([listed.status, created.status]).toStrictEqual([401, 401]);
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
      const [first, second] = await Promise.all([
        create(owner, "Twentieth"),
        create(owner, "Twenty-first"),
      ]);

      expect([first.status, second.status].toSorted(byNumber)).toStrictEqual([
        201, 409,
      ]);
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

      const response = await rename(owner, circle.id, "  Family ");

      expect(response.status).toBe(200);
      const renamed = decodeCircle(await response.json());

      expect(renamed.id).toBe(circle.id);
      expect(renamed.name).toBe("Family");
      await expect(namesOf(owner)).resolves.toStrictEqual(["Family"]);
    });

    it("changes only the letter case of the Circle's own name", async () => {
      const circle = await createCircle(owner, "work");

      const response = await rename(owner, circle.id, "Work");

      expect(response.status).toBe(200);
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

      const responses = await Promise.all([
        rename(owner, first.id, "Same"),
        rename(owner, second.id, "same"),
      ]);

      expect(
        responses.map(({ status }) => status).toSorted(byNumber)
      ).toStrictEqual([200, 409]);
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
      const malformed = await rename(owner, "not-a-uuid", "Anything");

      expect(unknown.status).toBe(404);
      await expect(tagOf(unknown)).resolves.toBe("CircleNotFound");
      expect(malformed.status).toBe(400);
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
    let other: User = NOBODY;

    let circle = decodeCircle({
      createdAt: new Date().toISOString(),
      friendCount: 0,
      id: UNKNOWN_ID,
      name: "",
    });

    beforeAll(async () => {
      owner = await signUp();
      friend = await signUp();
      other = await signUp();

      await befriend(owner, friend);
      await befriend(owner, other);

      circle = await createCircle(owner, "Secret Santa");
      await addMember(owner, circle.id, friend);
      await addMember(owner, circle.id, other);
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
      const response = await rename(owner, circle.id, "Secret Santa");

      expect(decodeCircle(await response.json()).friendCount).toBe(2);
    });

    it("lists none of the Owner's Circles to a Friend in one", async () => {
      await expect(list(friend)).resolves.toStrictEqual([]);
    });

    it("answers a Friend's rename and delete of the Owner's Circle with 404, as for an id no Circle holds", async () => {
      const renamed = await rename(friend, circle.id, "Mine now");
      const deleted = await remove(friend, circle.id);

      expect([renamed.status, deleted.status]).toStrictEqual([404, 404]);
      await expect(tagOf(renamed)).resolves.toBe("CircleNotFound");
      await expect(tagOf(deleted)).resolves.toBe("CircleNotFound");
      await expect(namesOf(owner)).resolves.toContain("Secret Santa");
    });

    it("names no Circle in what a Friend reads of the Owner", async () => {
      const friends = await handler(request("GET", "/friends", friend.cookie));

      expect(friends.status).toBe(200);
      await expect(friends.text()).resolves.not.toContain("Secret Santa");
    });

    it("keeps the Friends when their Circle is deleted", async () => {
      await expect(statusOf(remove(owner, circle.id))).resolves.toBe(204);

      const friends = await handler(request("GET", "/friends", owner.cookie));

      expect(
        Schema.decodeUnknownSync(Schema.Array(Schema.Unknown))(
          await friends.json()
        )
      ).toHaveLength(2);
    });
  });
});
