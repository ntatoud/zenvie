import { Effect, Layer, ManagedRuntime, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { Circle } from "@zenvie/contracts/circles/circle";
import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest as request,
  befriendUsers,
  signUpUser,
  testApp,
  TestDatabase,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));

const decodeListed = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(ListedWishlist))
);

const decodeCircle = Schema.decodeUnknownSync(Schema.toCodecJson(Circle));

const decodeTag = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

// One MemoMap: the app and `database` share one PGlite database, so a test
// can leave a Some naming nobody, as two racing deletes can (ADR 0010).
const memoMap = Layer.makeMemoMapUnsafe();

const database = ManagedRuntime.make(TestDatabase, { memoMap });

const handler = testApp(TestDatabase, { memoMap });

/** Makes `wishlistId` a Some that names nobody, straight in the database. */
const emptySome = async (wishlistId: string) => {
  await database.runPromise(
    Effect.gen(function* emptiesSome() {
      const sql = yield* SqlClient.SqlClient;

      yield* sql`UPDATE wishlists SET audience = 'some' WHERE id = ${wishlistId}`;
    })
  );
};

const ALL_FRIENDS = { kind: "all-friends" } as const;

const ONLY_ME = { kind: "only-me" } as const;

const UNKNOWN_ID = "0190a0a0-0000-7000-8000-000000000000";

const some = (
  circleIds: readonly string[],
  friendIds: readonly string[] = []
) => ({ circleIds, friendIds, kind: "some" });

type ReadAudience = Wishlist["audience"];

/** Who an Audience names, without the Friend count a Some reads with. */
const named = (audience: ReadAudience | undefined) => {
  if (audience?.kind !== "some") {
    return audience;
  }

  const { friendCount: _counted, ...names } = audience;

  return names;
};

const ok = async (req: Request, status = 200) => {
  const response = await handler(req);

  expect(response.status).toBe(status);

  return response;
};

let users = 0;

const signUp = async () => {
  users += 1;

  return await signUpUser(handler, `audience_${users}`, `User ${users}`);
};

const befriend = async (inviter: TestUser, invitee: TestUser) => {
  await befriendUsers(handler, inviter, invitee);
};

const createCircle = async (owner: TestUser, name: string) => {
  const response = await ok(
    request("POST", "/circles", owner.cookie, { name }),
    201
  );

  return decodeCircle(await response.json()).id;
};

const create = async (owner: TestUser, audience?: ApiBody) => {
  const body: ApiBody =
    audience === undefined
      ? { currency: "EUR", name: "Birthday" }
      : { audience, currency: "EUR", name: "Birthday" };

  return await handler(request("POST", "/wishlists", owner.cookie, body));
};

const createWishlist = async (owner: TestUser, audience?: ApiBody) => {
  const response = await create(owner, audience);

  expect(response.status).toBe(201);

  return decodeWishlist(await response.json());
};

const setAudience = async (owner: TestUser, id: string, audience: ApiBody) =>
  await handler(
    request("PUT", `/wishlists/${id}/audience`, owner.cookie, { audience })
  );

/** Sets the Audience of `id`, and returns the one the response carries. */
const changeAudience = async (
  owner: TestUser,
  id: string,
  audience: ApiBody
) => {
  const response = await setAudience(owner, id, audience);

  expect(response.status).toBe(200);

  return named(decodeWishlist(await response.json()).audience);
};

const statusOf = async (response: Promise<Response>) => {
  const { status } = await response;

  return status;
};

/** The Audience of `id` as its Owner lists it. */
const listed = async (owner: TestUser, id: string) => {
  const response = await ok(request("GET", "/wishlists", owner.cookie));

  return decodeListed(await response.json()).find(
    (wishlist) => wishlist.id === id
  )?.audience;
};

/** Who the Audience of `id` names, as its Owner lists it. */
const listedAudience = async (owner: TestUser, id: string) =>
  named(await listed(owner, id));

/** How many Friends the Some of `id` lets in, as its Owner lists it. */
const listedFriendCount = async (owner: TestUser, id: string) => {
  const audience = await listed(owner, id);

  return audience?.kind === "some" ? audience.friendCount : null;
};

const addToCircle = async (
  owner: TestUser,
  circleId: string,
  friend: TestUser
) => {
  await ok(
    request(
      "PUT",
      `/circles/${circleId}/friends/${friend.handle}`,
      owner.cookie
    ),
    204
  );
};

const tagOf = async (response: Response) =>
  decodeTag(await response.json())._tag;

describe("the Audience of a Wishlist", () => {
  let owner: TestUser = { cookie: "", email: "", handle: "", id: "" };
  let friend: TestUser = { cookie: "", email: "", handle: "", id: "" };
  let stranger: TestUser = { cookie: "", email: "", handle: "", id: "" };

  beforeAll(async () => {
    [owner, friend, stranger] = [
      await signUp(),
      await signUp(),
      await signUp(),
    ];
    await befriend(owner, friend);
  });

  afterAll(async () => {
    await database.dispose();
  });

  describe("POST /api/wishlists", () => {
    it("shows a Wishlist to All Friends when the audience is left out", async () => {
      const wishlist = await createWishlist(owner);

      expect(named(wishlist.audience)).toStrictEqual(ALL_FRIENDS);
      await expect(listedAudience(owner, wishlist.id)).resolves.toStrictEqual(
        ALL_FRIENDS
      );
    });

    it("creates a Wishlist for Only me", async () => {
      const wishlist = await createWishlist(owner, ONLY_ME);

      expect(named(wishlist.audience)).toStrictEqual(ONLY_ME);
    });

    it("creates a Wishlist for Some of the caller's Circles and Friends", async () => {
      const circleId = await createCircle(owner, "Family");

      const wishlist = await createWishlist(
        owner,
        some([circleId], [friend.id])
      );

      expect(named(wishlist.audience)).toStrictEqual(
        some([circleId], [friend.id])
      );
      await expect(listedAudience(owner, wishlist.id)).resolves.toStrictEqual(
        some([circleId], [friend.id])
      );
    });

    it("refuses a Some that names nobody with 400", async () => {
      const response = await create(owner, some([]));

      expect(response.status).toBe(400);
    });

    it("refuses another User's Circle with 404, creating nothing", async () => {
      const theirs = await createCircle(stranger, "Theirs");
      const before = await ok(request("GET", "/wishlists", owner.cookie));
      const count = decodeListed(await before.json()).length;

      const response = await create(owner, some([theirs]));

      expect(response.status).toBe(404);
      await expect(tagOf(response)).resolves.toBe("CircleNotFound");

      const after = await ok(request("GET", "/wishlists", owner.cookie));

      expect(decodeListed(await after.json())).toHaveLength(count);
    });

    it("refuses a User who is not the caller's Friend with 404", async () => {
      const response = await create(owner, some([], [stranger.id]));

      expect(response.status).toBe(404);
      await expect(tagOf(response)).resolves.toBe("FriendNotFound");
    });
  });

  describe("PUT /api/wishlists/:id/audience", () => {
    let id = "";
    let circleId = "";

    beforeAll(async () => {
      ({ id } = await createWishlist(owner));
      circleId = await createCircle(owner, "Colleagues");
    });

    it.each([
      ["Only me", () => ONLY_ME],
      ["Some Circles", () => some([circleId])],
      ["Some Friends", () => some([], [friend.id])],
      ["Some Circles and Friends", () => some([circleId], [friend.id])],
      ["All Friends", () => ALL_FRIENDS],
    ])("changes the Audience to %s", async (_kind, audienceOf) => {
      const audience = audienceOf();

      await expect(changeAudience(owner, id, audience)).resolves.toStrictEqual(
        audience
      );
      await expect(listedAudience(owner, id)).resolves.toStrictEqual(audience);
    });

    it("names each Circle and Friend once, however often it is sent", async () => {
      await expect(
        changeAudience(
          owner,
          id,
          some([circleId, circleId], [friend.id, friend.id])
        )
      ).resolves.toStrictEqual(some([circleId], [friend.id]));
    });

    it("names each once when the same id is sent in another letter case", async () => {
      await expect(
        changeAudience(
          owner,
          id,
          some(
            [circleId, circleId.toUpperCase()],
            [friend.id.toUpperCase(), friend.id]
          )
        )
      ).resolves.toStrictEqual(some([circleId], [friend.id]));
    });

    it("refuses a Some that names nobody with 400", async () => {
      await expect(statusOf(setAudience(owner, id, some([])))).resolves.toBe(
        400
      );
    });

    it("refuses another User's Circle with 404, changing nothing", async () => {
      await changeAudience(owner, id, ONLY_ME);
      const theirs = await createCircle(stranger, "Not yours");

      const circle = await setAudience(owner, id, some([theirs]));

      expect(circle.status).toBe(404);
      await expect(tagOf(circle)).resolves.toBe("CircleNotFound");
      await expect(
        statusOf(setAudience(owner, id, some([UNKNOWN_ID])))
      ).resolves.toBe(404);
      await expect(listedAudience(owner, id)).resolves.toStrictEqual(ONLY_ME);
    });

    it("refuses a User who is not the caller's Friend with 404, changing nothing", async () => {
      await changeAudience(owner, id, ONLY_ME);

      const user = await setAudience(owner, id, some([], [stranger.id]));

      expect(user.status).toBe(404);
      await expect(tagOf(user)).resolves.toBe("FriendNotFound");
      await expect(listedAudience(owner, id)).resolves.toStrictEqual(ONLY_ME);
    });

    it("answers 404 for another User's Wishlist", async () => {
      const theirs = await createWishlist(stranger);

      const response = await setAudience(owner, theirs.id, ONLY_ME);

      expect(response.status).toBe(404);
      await expect(tagOf(response)).resolves.toBe("WishlistNotFound");
    });

    it("answers 404 for a deleted Wishlist", async () => {
      const deleted = await createWishlist(owner);

      await ok(
        request("DELETE", `/wishlists/${deleted.id}`, owner.cookie),
        204
      );

      await expect(
        statusOf(setAudience(owner, deleted.id, ONLY_ME))
      ).resolves.toBe(404);
    });
  });

  describe("how many Friends a Some lets in", () => {
    it("counts a Friend named and in a named Circle once", async () => {
      const [alice, bob, carol] = [
        await signUp(),
        await signUp(),
        await signUp(),
      ];

      await befriend(alice, bob);
      await befriend(alice, carol);

      const family = await createCircle(alice, "Family");

      await addToCircle(alice, family, bob);
      await addToCircle(alice, family, carol);

      const wishlist = await createWishlist(
        alice,
        some([family], [bob.id, carol.id])
      );

      await expect(listedFriendCount(alice, wishlist.id)).resolves.toBe(2);
    });

    it("counts a Friend in two named Circles once", async () => {
      const [alice, bob, carol] = [
        await signUp(),
        await signUp(),
        await signUp(),
      ];

      await befriend(alice, bob);
      await befriend(alice, carol);

      const family = await createCircle(alice, "Family");
      const climbing = await createCircle(alice, "Climbing");

      await addToCircle(alice, family, bob);
      await addToCircle(alice, climbing, bob);
      await addToCircle(alice, climbing, carol);

      const wishlist = await createWishlist(alice, some([family, climbing]));

      await expect(listedFriendCount(alice, wishlist.id)).resolves.toBe(2);
    });

    it("counts none for a Circle with nobody in it", async () => {
      const empty = await createCircle(owner, "Empty");

      const wishlist = await createWishlist(owner, some([empty]));

      await expect(listedFriendCount(owner, wishlist.id)).resolves.toBe(0);
    });
  });

  describe("a Some left with nobody", () => {
    it("becomes Only me once its last Circle is deleted", async () => {
      const kept = await createCircle(owner, "Kept");
      const doomed = await createCircle(owner, "Doomed");
      const alone = await createWishlist(owner, some([doomed]));
      const shared = await createWishlist(owner, some([doomed, kept]));

      await ok(request("DELETE", `/circles/${doomed}`, owner.cookie), 204);

      await expect(listedAudience(owner, alone.id)).resolves.toStrictEqual(
        ONLY_ME
      );
      await expect(listedAudience(owner, shared.id)).resolves.toStrictEqual(
        some([kept])
      );
    });

    it("becomes Only me once its last Friend's Friendship ends", async () => {
      const [alice, bob, carol] = [
        await signUp(),
        await signUp(),
        await signUp(),
      ];

      await befriend(alice, bob);
      await befriend(alice, carol);

      const alone = await createWishlist(alice, some([], [bob.id]));
      const shared = await createWishlist(alice, some([], [bob.id, carol.id]));

      // Bob ends it: the Friendship ends whichever Friend removes the other.
      await ok(request("DELETE", `/friends/${alice.handle}`, bob.cookie), 204);

      await expect(listedAudience(alice, alone.id)).resolves.toStrictEqual(
        ONLY_ME
      );
      await expect(listedAudience(alice, shared.id)).resolves.toStrictEqual(
        some([], [carol.id])
      );
    });

    it("reads as Only me when two racing deletes left it naming nobody", async () => {
      const wishlist = await createWishlist(owner, ONLY_ME);

      await emptySome(wishlist.id);

      await expect(listedAudience(owner, wishlist.id)).resolves.toStrictEqual(
        ONLY_ME
      );
    });

    it("stays Some while one of its Circles is left", async () => {
      const circleId = await createCircle(owner, "Still here");
      const other = await signUp();

      await befriend(owner, other);

      const wishlist = await createWishlist(
        owner,
        some([circleId], [other.id])
      );

      await ok(
        request("DELETE", `/friends/${other.handle}`, owner.cookie),
        204
      );

      await expect(listedAudience(owner, wishlist.id)).resolves.toStrictEqual(
        some([circleId])
      );
    });
  });
});
