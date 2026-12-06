import { Schema } from "effect";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  apiRequest as request,
  befriendUsers,
  reservationSeenBy,
  signUpUser,
  testApp,
} from "#/modules/testing/index.ts";
import type { ApiBody, TestUser } from "#/modules/testing/index.ts";

const decodeWishlist = Schema.decodeUnknownSync(Schema.toCodecJson(Wishlist));

const decodeWish = Schema.decodeUnknownSync(Schema.toCodecJson(OwnedWish));

const decodeTagged = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

/** A Wish id no Wish has. */
const UNKNOWN_WISH = "0190a4c4-0000-7000-8000-000000000000";

/** The status and error tag of an answer. */
const refusal = async (response: Response) => {
  const { _tag: tag } = decodeTagged(await response.json());

  return { status: response.status, tag };
};

const wish = (title: string) => ({
  imageUrl: null,
  note: null,
  price: null,
  title,
  url: null,
});

const handler = testApp();

const signUp = async (displayName: string) =>
  await signUpUser(handler, displayName.toLowerCase(), displayName);

const addWish = async (cookie: string, wishlistId: string, title: string) => {
  const response = await handler(
    request("POST", `/wishlists/${wishlistId}/wishes`, cookie, wish(title))
  );

  expect(response.status).toBe(201);

  const { id } = decodeWish(await response.json());

  return id;
};

const reservation = async (
  method: "POST" | "PUT" | "DELETE",
  user: TestUser,
  wishId: string,
  comment?: string | null
) =>
  await handler(
    request(
      method,
      `/wishes/${wishId}/reservation`,
      user.cookie,
      comment === undefined ? undefined : { comment }
    )
  );

const reserve = async (
  user: TestUser,
  wishId: string,
  comment: string | null = null
) => await reservation("POST", user, wishId, comment);

const archive = async (wishId: string, reason: string) => {
  const response = await handler(
    request("POST", `/wishes/${wishId}/archive`, alice.cookie, { reason })
  );

  expect(response.status).toBe(200);
};

let alice: TestUser;
let bob: TestUser;
let carol: TestUser;
let dave: TestUser;
let wishlistId = "";

const setUp = async () => {
  alice = await signUp("Alice");
  bob = await signUp("Bob");
  carol = await signUp("Carol");
  // Dave is nobody's Friend.
  dave = await signUp("Dave");
  await befriendUsers(handler, alice, bob);
  await befriendUsers(handler, carol, alice);

  const created = await handler(
    request("POST", "/wishlists", alice.cookie, {
      currency: "EUR",
      name: "Birthday",
    })
  );

  ({ id: wishlistId } = decodeWishlist(await created.json()));
};

describe("/api/wishes/:id/reservation", () => {
  beforeAll(setUp);

  it("reserves a Friend's Wish with a trimmed comment, which every Friend then sees", async () => {
    const bike = await addWish(alice.cookie, wishlistId, "A bike");

    const response = await reserve(bob, bike, "  Split with Sam  ");

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toStrictEqual({
      comment: "Split with Sam",
      wishId: bike,
    });

    await expect(
      reservationSeenBy(handler, bob, alice.handle, bike)
    ).resolves.toStrictEqual({
      comment: "Split with Sam",
      isMine: true,
      reserver: { displayName: "Bob", id: bob.id },
      updatedSinceReserved: false,
    });
    await expect(
      reservationSeenBy(handler, carol, alice.handle, bike)
    ).resolves.toStrictEqual({
      comment: "Split with Sam",
      isMine: false,
      reserver: { displayName: "Bob", id: bob.id },
      updatedSinceReserved: false,
    });
  });

  it("keeps no comment for a blank one, and refuses one over 500 characters", async () => {
    const book = await addWish(alice.cookie, wishlistId, "A book");
    const tooLong = await reserve(bob, book, "a".repeat(501));

    expect(tooLong.status).toBe(400);

    const blank = await reserve(bob, book, "   ");

    expect(blank.status).toBe(201);
    await expect(blank.json()).resolves.toStrictEqual({
      comment: null,
      wishId: book,
    });

    const longest = await reservation("PUT", bob, book, "a".repeat(500));

    expect(longest.status).toBe(200);
  });
});

describe("/api/wishes/:id/reservation, racing and repeating", () => {
  it("lets one of two Friends reserving at once through, and refuses the other", async () => {
    const lamp = await addWish(alice.cookie, wishlistId, "A lamp");

    const answers = await Promise.all([
      reserve(bob, lamp),
      reserve(carol, lamp),
    ]);

    const statuses = answers
      .map(({ status }) => status)
      .toSorted((a, b) => a - b);

    expect(statuses).toStrictEqual([201, 409]);

    const refused = answers.find(({ status }) => status === 409);

    expect(refused).toBeDefined();
    await expect(refusal(refused ?? Response.error())).resolves.toStrictEqual({
      status: 409,
      tag: "WishAlreadyReserved",
    });
  });

  it("refuses a second Reservation, even by the same Friend", async () => {
    const pen = await addWish(alice.cookie, wishlistId, "A pen");
    await reserve(bob, pen);

    await expect(refusal(await reserve(bob, pen))).resolves.toStrictEqual({
      status: 409,
      tag: "WishAlreadyReserved",
    });
    await expect(refusal(await reserve(carol, pen))).resolves.toStrictEqual({
      status: 409,
      tag: "WishAlreadyReserved",
    });
  });

  it("refuses the Owner reserving their own Wish", async () => {
    const mug = await addWish(alice.cookie, wishlistId, "A mug");

    await expect(refusal(await reserve(alice, mug))).resolves.toStrictEqual({
      status: 403,
      tag: "OwnWish",
    });
  });
});

describe("/api/wishes/:id/reservation, who may reserve", () => {
  it("answers 404 to a TestUser who is not the Owner's Friend, and for an unknown or deleted Wish", async () => {
    const cup = await addWish(alice.cookie, wishlistId, "A cup");
    const gone = await addWish(alice.cookie, wishlistId, "Gone");

    const deleted = await handler(
      request("DELETE", `/wishes/${gone}`, alice.cookie)
    );

    expect(deleted.status).toBe(204);

    const notFound = { status: 404, tag: "WishNotFound" };

    await expect(refusal(await reserve(dave, cup))).resolves.toStrictEqual(
      notFound
    );
    await expect(
      refusal(await reserve(bob, UNKNOWN_WISH))
    ).resolves.toStrictEqual(notFound);
    await expect(refusal(await reserve(bob, gone))).resolves.toStrictEqual(
      notFound
    );
  });

  it("refuses reserving an archived Wish, and cancelling a Reservation of one", async () => {
    const kite = await addWish(alice.cookie, wishlistId, "A kite");
    const ball = await addWish(alice.cookie, wishlistId, "A ball");
    await reserve(bob, ball);

    await Promise.all([archive(kite, "Received"), archive(ball, "Received")]);

    const archivedWish = { status: 409, tag: "WishArchived" };

    await expect(refusal(await reserve(carol, kite))).resolves.toStrictEqual(
      archivedWish
    );
    await expect(
      refusal(await reservation("DELETE", bob, ball))
    ).resolves.toStrictEqual(archivedWish);
  });
});

describe("/api/wishes/:id/reservation, editing the comment", () => {
  it("lets the author edit their comment, and clear it", async () => {
    const hat = await addWish(alice.cookie, wishlistId, "A hat");
    await reserve(bob, hat, "Red");

    const edited = await reservation("PUT", bob, hat, " Blue ");

    expect(edited.status).toBe(200);
    await expect(edited.json()).resolves.toStrictEqual({
      comment: "Blue",
      wishId: hat,
    });
    await expect(
      reservationSeenBy(handler, carol, alice.handle, hat)
    ).resolves.toMatchObject({
      comment: "Blue",
    });

    const cleared = await reservation("PUT", bob, hat, "");

    await expect(cleared.json()).resolves.toStrictEqual({
      comment: null,
      wishId: hat,
    });
  });

  it("refuses an edit of the comment by anyone but the author", async () => {
    const cap = await addWish(alice.cookie, wishlistId, "A cap");
    await reserve(bob, cap, "Red");

    await expect(
      refusal(await reservation("PUT", carol, cap, "Mine now"))
    ).resolves.toStrictEqual({ status: 404, tag: "ReservationNotFound" });
    await expect(
      refusal(await reservation("PUT", alice, cap, "Peek"))
    ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
    await expect(
      reservationSeenBy(handler, carol, alice.handle, cap)
    ).resolves.toMatchObject({
      comment: "Red",
    });
  });
});

describe("/api/wishes/:id/reservation, cancelling", () => {
  it("lets only the author cancel, which makes the Wish available again", async () => {
    const tent = await addWish(alice.cookie, wishlistId, "A tent");
    await reserve(bob, tent);

    await expect(
      refusal(await reservation("DELETE", carol, tent))
    ).resolves.toStrictEqual({ status: 404, tag: "ReservationNotFound" });

    const cancelled = await reservation("DELETE", bob, tent);

    expect(cancelled.status).toBe(204);
    await expect(
      reservationSeenBy(handler, carol, alice.handle, tent)
    ).resolves.toBeNull();
    await expect(
      refusal(await reservation("DELETE", bob, tent))
    ).resolves.toStrictEqual({ status: 404, tag: "ReservationNotFound" });

    const again = await reserve(carol, tent);

    expect(again.status).toBe(201);
  });

  it("answers 401 without a Session", async () => {
    const response = await handler(
      request("POST", `/wishes/${UNKNOWN_WISH}/reservation`, undefined, {
        comment: null,
      })
    );

    expect(response.status).toBe(401);
  });
});

describe("/api/wishes/:id/reservation, the Owner's answers", () => {
  it("leaves every answer the Owner gets unchanged by a Reservation", async () => {
    const scarf = await addWish(alice.cookie, wishlistId, "A scarf");
    const gloves = await addWish(alice.cookie, wishlistId, "Gloves");
    await archive(gloves, "AlreadyHave");

    const ownerReads = async () =>
      await Promise.all(
        [
          "/wishlists",
          `/wishlists/${wishlistId}/wishes`,
          `/wishlists/${wishlistId}/history`,
        ].map(async (path) => {
          const response = await handler(request("GET", path, alice.cookie));

          return await response.text();
        })
      );

    const before = await ownerReads();
    const reserved = await reserve(bob, scarf, "Secret");

    expect(reserved.status).toBe(201);
    await expect(ownerReads()).resolves.toStrictEqual(before);
  });
});

describe("/api/wishes/:id/reservation, the Owner's writes", () => {
  it("answers the Owner's writes of a reserved Wish with no trace of its Reservation", async () => {
    const socks = await addWish(alice.cookie, wishlistId, "Socks");
    await reserve(bob, socks, "Secret");

    /** The body of the Owner's write, which must succeed. */
    const write = async (method: string, path: string, body?: ApiBody) => {
      const response = await handler(request(method, path, alice.cookie, body));

      expect(response.status).toBe(200);

      return await response.text();
    };

    const edited = await write("PUT", `/wishes/${socks}`, wish("Wool socks"));

    const archived = await write("POST", `/wishes/${socks}/archive`, {
      reason: "Received",
    });

    const restored = await write("DELETE", `/wishes/${socks}/archive`);

    for (const body of [edited, archived, restored]) {
      expect(body).not.toContain("reserv");
      expect(body).not.toContain("Secret");
      expect(body).not.toContain(bob.id);
    }
  });
});
