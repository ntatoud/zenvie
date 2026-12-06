import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import {
  FriendSecretWish,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { ReservedGroup } from "@zenvie/contracts/wishlists/reserved";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest as request,
  befriendUsers,
  signUpUser,
  TEST_PASSWORD,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeSecret = Schema.decodeUnknownSync(
  Schema.toCodecJson(FriendSecretWish)
);

const decodeOpened = Schema.decodeUnknownSync(
  Schema.toCodecJson(OpenedFriendWishlist)
);

const decodeReserved = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(ReservedGroup))
);

const decodeWishes = Schema.decodeUnknownSync(
  Schema.toCodecJson(Schema.Array(OwnedWish))
);

const decodeWish = Schema.decodeUnknownSync(Schema.toCodecJson(OwnedWish));
const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));

const decodeTag = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

const handler = testApp();

const call = async (
  user: TestUser,
  method: "DELETE" | "GET" | "POST" | "PUT",
  path: string,
  body?: ApiBody
) => await handler(request(method, path, user.cookie, body));

/** The body of a call that must answer `status`. */
const expectStatus = async (response: Response, status: number) => {
  expect(response.status).toBe(status);

  if (status === 204) {
    return null;
  }

  const body: unknown = await response.json();

  return body;
};

const statusAndTag = async (response: Response) => ({
  status: response.status,
  tag: decodeTag(await response.json())._tag,
});

let users = 0;

const join = async (): Promise<TestUser> => {
  users += 1;

  return await signUpUser(handler, `secret_${users}`, `Secret ${users}`);
};

const wishFields = (title: string) => ({
  imageUrl: null,
  note: null,
  price: null,
  title,
  url: null,
});

const ALL_FRIENDS = { kind: "all-friends" };

/** A Wishlist of `owner` with `audience`, holding one Wish of theirs. */
const wishlistOf = async (owner: TestUser, audience: ApiBody = ALL_FRIENDS) => {
  const { id } = decodeWishlist(
    await expectStatus(
      await call(owner, "POST", "/wishlists", {
        audience,
        currency: "EUR",
        name: `List ${users}`,
      }),
      201
    )
  );

  const wish = decodeWish(
    await expectStatus(
      await call(owner, "POST", `/wishlists/${id}/wishes`, wishFields("Own")),
      201
    )
  );

  return { id, wishId: wish.id };
};

const addSecret = async (
  friend: TestUser,
  owner: TestUser,
  wishlistId: string,
  body: ApiBody
) =>
  await call(
    friend,
    "POST",
    `/friends/${owner.handle}/wishlists/${wishlistId}/secret-wishes`,
    body
  );

/** A Secret Wish `friend` adds to `owner`'s Wishlist, reserved unless `reserve` is false. */
const secretOf = async (
  friend: TestUser,
  owner: TestUser,
  wishlistId: string,
  extra: ApiBody = {}
) =>
  decodeSecret(
    await expectStatus(
      await addSecret(friend, owner, wishlistId, {
        ...wishFields("Secret"),
        ...extra,
      }),
      201
    )
  );

const openedBy = async (viewer: TestUser, owner: TestUser, id: string) =>
  decodeOpened(
    await expectStatus(
      await call(viewer, "GET", `/friends/${owner.handle}/wishlists/${id}`),
      200
    )
  ).wishlist;

const secretsSeenBy = async (viewer: TestUser, owner: TestUser, id: string) => {
  const { secretWishes } = await openedBy(viewer, owner, id);

  return secretWishes;
};

/** `user` reserves `wishId` with no comment. */
const reserveAs = async (user: TestUser, wishId: string) => {
  await expectStatus(
    await call(user, "POST", `/wishes/${wishId}/reservation`, {
      comment: null,
    }),
    201
  );
};

const reservationsOf = async (user: TestUser) =>
  decodeReserved(
    await expectStatus(await call(user, "GET", "/reservations"), 200)
  ).flatMap(({ reservations }) => reservations);

const reservedIdsOf = async (user: TestUser) => {
  const reservations = await reservationsOf(user);

  return reservations.map(({ wishId }) => wishId);
};

/** `user`'s Reservation of `wishId` in their Reserved, if they hold one. */
const reservationOf = async (user: TestUser, wishId: string) => {
  const reservations = await reservationsOf(user);

  return reservations.find((reservation) => reservation.wishId === wishId);
};

/** Where `user`'s Reservation of `wishId` stands in their Reserved, if they hold one. */
const reservedStateOf = async (user: TestUser, wishId: string) => {
  const reservation = await reservationOf(user, wishId);

  return reservation?.state._tag;
};

/**
 * Three new Users: an Owner, `host`, and two of their Friends, `creator` and
 * `other`, who are not Friends.
 */
const hostAndTwoFriends = async () => {
  const [host, creator, other] = [await join(), await join(), await join()];

  await befriendUsers(handler, host, creator);
  await befriendUsers(handler, host, other);

  return { creator, host, other };
};

type Trio = Awaited<ReturnType<typeof hostAndTwoFriends>>;

/**
 * A new trio, and on `host`'s new Wishlist `id` two Secret Wishes of
 * `creator`: `creatorReserved`, reserved by `creator`, and `otherReserved`,
 * reserved by `other`.
 */
const trioWithReservedSecrets = async () => {
  const trio = await hostAndTwoFriends();
  const { creator, host, other } = trio;
  const { id } = await wishlistOf(host);
  const creatorReserved = await secretOf(creator, host, id);
  const otherReserved = await secretOf(creator, host, id, { reserve: false });

  await reserveAs(other, otherReserved.id);

  return {
    ...trio,
    creatorReserved: creatorReserved.id,
    id,
    otherReserved: otherReserved.id,
  };
};

const hostEndsFriendship = async ({ creator, host }: Trio) =>
  await call(host, "DELETE", `/friends/${creator.handle}`);

const creatorEndsFriendship = async ({ creator, host }: Trio) =>
  await call(creator, "DELETE", `/friends/${host.handle}`);

const creatorDeletesSelf = async ({ creator }: Trio) =>
  await call(creator, "POST", "/me/delete", { password: TEST_PASSWORD });

const NOTED = {
  note: "From the three of us",
  price: 40,
  title: "Noted",
  url: "https://example.com/noted",
};

/**
 * A new trio, and on `host`'s new Wishlist `id` a Secret Wish of `creator`
 * with a note, link and price, `noted`, reserved by `other`.
 */
const trioWithNotedSecret = async () => {
  const trio = await hostAndTwoFriends();
  const { creator, host, other } = trio;
  const { id } = await wishlistOf(host);

  const noted = await secretOf(creator, host, id, {
    ...NOTED,
    reserve: false,
  });

  await reserveAs(other, noted.id);

  return { ...trio, id, noted: noted.id };
};

const blank: TestUser = { cookie: "", email: "", handle: "", id: "" };

describe("Secret Wishes", () => {
  let owner = blank;
  let alice = blank;
  let bob = blank;
  let stranger = blank;

  beforeAll(async () => {
    [owner, alice, bob, stranger] = [
      await join(),
      await join(),
      await join(),
      await join(),
    ];

    await befriendUsers(handler, owner, alice);
    await befriendUsers(handler, owner, bob);
  });

  describe("POST /api/friends/:handle/wishlists/:id/secret-wishes", () => {
    it("adds one reserved by its creator by default, with who added it", async () => {
      const { id } = await wishlistOf(owner);

      const secret = await secretOf(alice, owner, id, {
        note: "She said so in May",
      });

      expect(secret).toMatchObject({
        addedBy: { displayName: "Secret 2", id: alice.id },
        isMine: true,
        note: "She said so in May",
        reservation: { isMine: true, reserver: { id: alice.id } },
        title: "Secret",
      });
    });

    it("leaves it free when `reserve` is false, and another Friend reserves it", async () => {
      const { id } = await wishlistOf(owner);

      const secret = await secretOf(alice, owner, id, { reserve: false });

      expect(secret.reservation).toBeNull();

      await reserveAs(bob, secret.id);

      const seen = await openedBy(alice, owner, id);

      expect(seen.secretWishes[0]?.reservation).toMatchObject({
        isMine: false,
        reserver: { id: bob.id },
      });
    });

    it("shows it to the Friends apart from the Owner's Wishes, with who added it", async () => {
      const { id, wishId } = await wishlistOf(owner);
      const secret = await secretOf(alice, owner, id);

      const seen = await openedBy(bob, owner, id);

      expect(seen.wishes.map((wish) => wish.id)).toStrictEqual([wishId]);
      expect(seen.secretWishes).toHaveLength(1);
      expect(seen.secretWishes[0]).toMatchObject({
        addedBy: { id: alice.id },
        id: secret.id,
        isMine: false,
        reservation: { isMine: false, reserver: { id: alice.id } },
      });
    });

    it("answers 404 for an Only me Wishlist, one outside the caller's Audience, the caller's own, or a stranger's", async () => {
      const onlyMe = await wishlistOf(owner, { kind: "only-me" });

      const forBob = await wishlistOf(owner, {
        circleIds: [],
        friendIds: [bob.id],
        kind: "some",
      });

      const own = await wishlistOf(alice);
      const strangers = await wishlistOf(stranger);

      const refusals = [
        await addSecret(alice, owner, onlyMe.id, wishFields("A")),
        await addSecret(alice, owner, forBob.id, wishFields("A")),
        await addSecret(alice, alice, own.id, wishFields("A")),
        await addSecret(alice, stranger, strangers.id, wishFields("A")),
      ];

      await expect(
        Promise.all(refusals.map(statusAndTag))
      ).resolves.toStrictEqual(
        Array.from({ length: 4 }, () => ({
          status: 404,
          tag: "FriendNotFound",
        }))
      );

      await expectStatus(
        await addSecret(bob, owner, forBob.id, wishFields("B")),
        201
      );
    });

    it("refuses a Wish's invalid fields with 400", async () => {
      const { id } = await wishlistOf(owner);

      const response = await addSecret(alice, owner, id, wishFields(" "));

      expect(response.status).toBe(400);
    });
  });

  describe("the Owner never learns of one", () => {
    it("leaves it out of the Wishes, History, Wishlists and Reserved", async () => {
      const { id, wishId } = await wishlistOf(owner);
      await secretOf(alice, owner, id);

      const wishes = decodeWishes(
        await expectStatus(
          await call(owner, "GET", `/wishlists/${id}/wishes`),
          200
        )
      );

      const history = await expectStatus(
        await call(owner, "GET", `/wishlists/${id}/history`),
        200
      );

      const listed = await expectStatus(
        await call(owner, "GET", "/wishlists"),
        200
      );

      expect(wishes.map((wish) => wish.id)).toStrictEqual([wishId]);
      expect(history).toStrictEqual([]);
      expect(JSON.stringify(listed)).not.toContain("Secret");
      await expect(reservedIdsOf(owner)).resolves.toStrictEqual([]);
    });

    it("answers 404 to every Owner endpoint that names it, as for an unknown Wish", async () => {
      const { id } = await wishlistOf(owner);
      const secret = await secretOf(alice, owner, id, { reserve: false });

      const responses = [
        await call(owner, "PUT", `/wishes/${secret.id}`, wishFields("Mine")),
        await call(owner, "DELETE", `/wishes/${secret.id}`),
        await call(owner, "POST", `/wishes/${secret.id}/archive`, {
          reason: "Received",
        }),
        await call(owner, "DELETE", `/wishes/${secret.id}/archive`),
        await call(owner, "POST", `/wishes/${secret.id}/reservation`, {
          comment: null,
        }),
        await call(
          owner,
          "PUT",
          `/secret-wishes/${secret.id}`,
          wishFields("Mine")
        ),
        await call(owner, "DELETE", `/secret-wishes/${secret.id}`),
      ];

      expect(responses.map((response) => response.status)).toStrictEqual(
        Array.from({ length: responses.length }, () => 404)
      );

      await expectStatus(
        await call(owner, "DELETE", `/secret-wishes/${secret.id}`),
        404
      );
      await expect(secretsSeenBy(bob, owner, id)).resolves.toHaveLength(1);
    });
  });

  describe("PUT /api/secret-wishes/:id", () => {
    it("lets only its creator edit it, and tells another Friend's Reservation it changed", async () => {
      const { id } = await wishlistOf(owner);
      const secret = await secretOf(alice, owner, id, { reserve: false });

      await reserveAs(bob, secret.id);

      await expect(
        statusAndTag(
          await call(
            bob,
            "PUT",
            `/secret-wishes/${secret.id}`,
            wishFields("Bob's")
          )
        )
      ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });

      const edited = decodeSecret(
        await expectStatus(
          await call(alice, "PUT", `/secret-wishes/${secret.id}`, {
            ...wishFields("Edited"),
            price: 2500,
          }),
          200
        )
      );

      expect(edited).toMatchObject({ price: 2500, title: "Edited" });

      const seen = await openedBy(bob, owner, id);

      expect(seen.secretWishes[0]?.reservation).toMatchObject({
        updatedSinceReserved: true,
      });
    });

    it("answers 404 for an Owner's Wish", async () => {
      const { wishId } = await wishlistOf(owner);

      await expect(
        statusAndTag(
          await call(alice, "PUT", `/secret-wishes/${wishId}`, wishFields("X"))
        )
      ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
    });
  });

  describe("DELETE /api/secret-wishes/:id", () => {
    it("is refused while another Friend holds its Reservation, then deletes it", async () => {
      const { id } = await wishlistOf(owner);
      const secret = await secretOf(alice, owner, id, { reserve: false });

      await reserveAs(bob, secret.id);

      await expect(
        statusAndTag(await call(alice, "DELETE", `/secret-wishes/${secret.id}`))
      ).resolves.toStrictEqual({ status: 409, tag: "SecretWishReserved" });

      await expect(
        statusAndTag(await call(bob, "DELETE", `/secret-wishes/${secret.id}`))
      ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });

      await expectStatus(
        await call(bob, "DELETE", `/wishes/${secret.id}/reservation`),
        204
      );
      await expectStatus(
        await call(alice, "DELETE", `/secret-wishes/${secret.id}`),
        204
      );

      await expect(secretsSeenBy(bob, owner, id)).resolves.toStrictEqual([]);
    });

    it("takes its creator's own Reservation along", async () => {
      const { id } = await wishlistOf(owner);
      const secret = await secretOf(alice, owner, id);

      await expectStatus(
        await call(alice, "DELETE", `/secret-wishes/${secret.id}`),
        204
      );

      await expect(reservedIdsOf(alice)).resolves.not.toContain(secret.id);
      await expectStatus(
        await call(alice, "DELETE", `/secret-wishes/${secret.id}`),
        404
      );
    });
  });

  describe("GET /api/reservations", () => {
    it("lists a reserved one under its Owner with its Wishlist's name, marked as a Secret Wish, and cancels it", async () => {
      const { id, wishId } = await wishlistOf(owner);
      const secret = await secretOf(alice, owner, id);
      await reserveAs(alice, wishId);

      const { name } = await openedBy(alice, owner, id);

      const reserved = decodeReserved(
        await expectStatus(await call(alice, "GET", "/reservations"), 200)
      );

      const group = reserved.find((each) => each.owner.id === owner.id);

      expect(
        group?.reservations
          .filter((each) => [secret.id, wishId].includes(each.wishId))
          .map(({ secret: isSecret, state, title, wishlistName }) => ({
            isSecret,
            state,
            title,
            wishlistName,
          }))
      ).toStrictEqual([
        {
          isSecret: false,
          state: { _tag: "Active" },
          title: "Own",
          wishlistName: name,
        },
        {
          isSecret: true,
          state: { _tag: "Active" },
          title: "Secret",
          wishlistName: name,
        },
      ]);

      await expectStatus(
        await call(alice, "DELETE", `/wishes/${secret.id}/reservation`),
        204
      );
      await expect(reservedIdsOf(alice)).resolves.not.toContain(secret.id);
      await expect(secretsSeenBy(bob, owner, id)).resolves.toMatchObject([
        { id: secret.id, reservation: null },
      ]);
    });
  });

  describe("a creator who lost sight of the Wishlist", () => {
    it("can no longer edit or delete it; their Reservation stays, cancellable, and the others still see it", async () => {
      const { id } = await wishlistOf(owner);
      const secret = await secretOf(alice, owner, id);

      await expectStatus(
        await call(owner, "PUT", `/wishlists/${id}/audience`, {
          audience: { circleIds: [], friendIds: [bob.id], kind: "some" },
        }),
        200
      );

      const refusals = [
        await call(
          alice,
          "PUT",
          `/secret-wishes/${secret.id}`,
          wishFields("X")
        ),
        await call(alice, "DELETE", `/secret-wishes/${secret.id}`),
      ];

      await expect(
        Promise.all(refusals.map(statusAndTag))
      ).resolves.toStrictEqual([
        { status: 404, tag: "WishNotFound" },
        { status: 404, tag: "WishNotFound" },
      ]);

      await expect(secretsSeenBy(bob, owner, id)).resolves.toMatchObject([
        { addedBy: { id: alice.id }, id: secret.id },
      ]);
      await expect(reservedIdsOf(alice)).resolves.toContain(secret.id);
      await expectStatus(
        await call(alice, "DELETE", `/wishes/${secret.id}/reservation`),
        204
      );
    });
  });

  describe("when the Friendship between its creator and the Owner ends", () => {
    it("deletes it when the Owner ends it; another Friend's Reservation keeps a Wish deleted trace", async () => {
      const trio = await trioWithReservedSecrets();
      const { creator, creatorReserved, host, id, other, otherReserved } = trio;

      await expectStatus(await hostEndsFriendship(trio), 204);

      await expect(secretsSeenBy(other, host, id)).resolves.toStrictEqual([]);
      await expect(reservedStateOf(other, otherReserved)).resolves.toBe(
        "WishDeleted"
      );
      await expect(reservedIdsOf(creator)).resolves.not.toContain(
        creatorReserved
      );
    });

    it("deletes those of both sides when the creator ends it", async () => {
      const trio = await trioWithReservedSecrets();
      const { creator, host, id, other, otherReserved } = trio;
      const creators = await wishlistOf(creator);
      const hosts = await secretOf(host, creator, creators.id);

      await expectStatus(await creatorEndsFriendship(trio), 204);

      await expect(secretsSeenBy(other, host, id)).resolves.toStrictEqual([]);
      await expect(reservedStateOf(other, otherReserved)).resolves.toBe(
        "WishDeleted"
      );
      await expect(reservedIdsOf(host)).resolves.not.toContain(hosts.id);
    });

    it("leaves another Friend's Secret Wishes on the Owner's Wishlist", async () => {
      const trio = await hostAndTwoFriends();
      const { creator, host, other } = trio;
      const { id } = await wishlistOf(host);
      const others = await secretOf(other, host, id);
      await secretOf(creator, host, id);

      await expectStatus(await hostEndsFriendship(trio), 204);

      await expect(secretsSeenBy(other, host, id)).resolves.toMatchObject([
        { id: others.id },
      ]);
    });

    it("deletes it when its creator deletes themselves, with the same trace", async () => {
      const trio = await trioWithReservedSecrets();
      const { host, id, other, otherReserved } = trio;

      await expectStatus(await creatorDeletesSelf(trio), 204);

      await expect(secretsSeenBy(other, host, id)).resolves.toStrictEqual([]);
      await expect(reservedStateOf(other, otherReserved)).resolves.toBe(
        "WishDeleted"
      );

      const wishes = decodeWishes(
        await expectStatus(
          await call(host, "GET", `/wishlists/${id}/wishes`),
          200
        )
      );

      expect(wishes.map((wish) => wish.title)).toStrictEqual(["Own"]);
    });
  });

  describe("when its creator deletes themselves", () => {
    it("erases its note; another Friend's Reservation keeps its title, link and price", async () => {
      const trio = await trioWithNotedSecret();
      const { noted, other } = trio;

      await expectStatus(await creatorDeletesSelf(trio), 204);

      await expect(reservationOf(other, noted)).resolves.toMatchObject({
        note: null,
        price: NOTED.price,
        state: { _tag: "WishDeleted" },
        title: NOTED.title,
        url: NOTED.url,
      });
    });

    it("erases its note on a deleted Wishlist too", async () => {
      const trio = await trioWithNotedSecret();
      const { host, id, noted, other } = trio;

      await expectStatus(await call(host, "DELETE", `/wishlists/${id}`), 204);
      await expectStatus(await creatorDeletesSelf(trio), 204);

      await expect(reservationOf(other, noted)).resolves.toMatchObject({
        note: null,
        state: { _tag: "WishlistDeleted" },
        title: NOTED.title,
      });
    });

    it("keeps its note when the Friendship ends instead", async () => {
      const trio = await trioWithNotedSecret();
      const { noted, other } = trio;

      await expectStatus(await hostEndsFriendship(trio), 204);

      await expect(reservationOf(other, noted)).resolves.toMatchObject({
        note: NOTED.note,
        state: { _tag: "WishDeleted" },
      });
    });
  });

  describe("when the Owner deletes its Wishlist", () => {
    it("goes too; another Friend's Reservation keeps a Wishlist deleted trace", async () => {
      const { host, id, other, otherReserved } =
        await trioWithReservedSecrets();

      await expectStatus(await call(host, "DELETE", `/wishlists/${id}`), 204);

      await expect(reservedStateOf(other, otherReserved)).resolves.toBe(
        "WishlistDeleted"
      );
      await expectStatus(
        await call(other, "GET", `/friends/${host.handle}/wishlists/${id}`),
        404
      );
    });

    it.each([
      { end: hostEndsFriendship, name: "the Friendship ends" },
      { end: creatorDeletesSelf, name: "its creator deletes themselves" },
    ])(
      "keeps the Wishlist deleted trace when $name afterwards",
      async ({ end }) => {
        const trio = await trioWithReservedSecrets();
        const { host, id, other, otherReserved } = trio;

        await expectStatus(await call(host, "DELETE", `/wishlists/${id}`), 204);
        await expectStatus(await end(trio), 204);

        await expect(reservedStateOf(other, otherReserved)).resolves.toBe(
          "WishlistDeleted"
        );
      }
    );
  });
});
