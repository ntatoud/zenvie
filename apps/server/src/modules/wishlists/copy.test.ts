import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { Notification } from "@zenvie/contracts/notifications/notification";
import { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";
import {
  FriendSecretWish,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";

import {
  addWish,
  befriendUsers,
  bodyOf,
  callAs,
  createWishlist,
  FILES_URL,
  pictureRequest,
  recordedFiles,
  refusalOf,
  reservationSeenBy,
  setWishPicture,
  signUpNext,
  statusOf,
  testApp,
  wishPicturePath,
  withFlagsOn,
} from "#/test/harness.ts";
import type { ApiBody, TestUser } from "#/test/harness.ts";
import { extendedWebp } from "#/test/webp.ts";

const HTTP_CREATED = 201;

const NO_ID = "0190a0a0-0000-7000-8000-000000000000";

const files = recordedFiles();

const handler = testApp(withFlagsOn(["copy-wish"]), { files: files.layer });

const keyIn = (url: string | null) => url?.replace(`${FILES_URL}/`, "");

const book = {
  note: "The paperback",
  price: 1999,
  title: "A book",
  url: "https://example.com/book",
} satisfies ApiBody;

const copyRequest = async (
  user: TestUser,
  wishId: string,
  wishlistId: string
) =>
  await callAs(handler, user, "POST", `/wishes/${wishId}/copy`, { wishlistId });

const copied = async (user: TestUser, wishId: string, wishlistId: string) =>
  await bodyOf(OwnedWish, copyRequest(user, wishId, wishlistId), HTTP_CREATED);

const wishesOf = async (user: TestUser, wishlistId: string) =>
  await bodyOf(
    Schema.Array(OwnedWish),
    callAs(handler, user, "GET", `/wishlists/${wishlistId}/wishes`)
  );

const historyOf = async (user: TestUser, wishlistId: string) =>
  await bodyOf(
    Schema.Array(ArchivedWish),
    callAs(handler, user, "GET", `/wishlists/${wishlistId}/history`)
  );

const twoWishlists = async (targetCurrency = "EUR") => {
  const owner = await signUpNext(handler, "copier");
  const source = await createWishlist(handler, owner);

  const target = await createWishlist(handler, owner, {
    currency: targetCurrency,
    name: "Christmas",
  });

  const wish = await addWish(handler, owner, source.id, book);

  return { owner, source, target, wish };
};

describe("POST /api/wishes/:id/copy", () => {
  it("adds a Wish to the target with the title, link and price, never the note", async () => {
    const { owner, source, target, wish } = await twoWishlists();

    const copy = await copied(owner, wish.id, target.id);

    expect(copy).toMatchObject({
      note: null,
      pictureUrl: null,
      price: 1999,
      title: "A book",
      url: "https://example.com/book",
    });
    expect(copy.id).not.toBe(wish.id);
    await expect(wishesOf(owner, target.id)).resolves.toStrictEqual([copy]);
    await expect(wishesOf(owner, source.id)).resolves.toMatchObject([
      { id: wish.id, note: "The paperback", pictureUrl: null },
    ]);
  });

  it("gives the copy a stored picture of its own, the same as the source's", async () => {
    const { owner, target, wish } = await twoWishlists();
    const sourceUrl = await setWishPicture(handler, owner, wish.id);

    const copy = await copied(owner, wish.id, target.id);

    const hash = sourceUrl.split("/").at(-1);
    expect(copy.pictureUrl).toBe(`${FILES_URL}/wish/${copy.id}/${hash}`);
    expect(files.held).toContain(keyIn(copy.pictureUrl));
  });

  it("keeps the copy's picture through the source's change, removal and delete", async () => {
    const { owner, source, target, wish } = await twoWishlists();
    await setWishPicture(handler, owner, wish.id);
    const copy = await copied(owner, wish.id, target.id);
    const path = wishPicturePath(wish.id);

    await setWishPicture(handler, owner, wish.id, {
      body: extendedWebp(800, 600),
    });
    await callAs(handler, owner, "DELETE", path);
    await setWishPicture(handler, owner, wish.id);
    await callAs(handler, owner, "DELETE", `/wishes/${wish.id}`);

    await expect(wishesOf(owner, source.id)).resolves.toStrictEqual([]);
    await expect(wishesOf(owner, target.id)).resolves.toMatchObject([
      { id: copy.id, pictureUrl: copy.pictureUrl },
    ]);
    expect(files.held).toContain(keyIn(copy.pictureUrl));
  });

  it("keeps the source's picture through the copy's change and delete", async () => {
    const { owner, source, target, wish } = await twoWishlists();
    const sourceUrl = await setWishPicture(handler, owner, wish.id);
    const copy = await copied(owner, wish.id, target.id);

    await handler(
      pictureRequest(
        owner.cookie,
        wishPicturePath(copy.id),
        extendedWebp(800, 600)
      )
    );
    await callAs(handler, owner, "DELETE", `/wishes/${copy.id}`);

    await expect(wishesOf(owner, source.id)).resolves.toMatchObject([
      { id: wish.id, pictureUrl: sourceUrl },
    ]);
    expect(files.held).toContain(keyIn(sourceUrl));
    expect(
      [...files.held].filter((key) => key.startsWith(`wish/${copy.id}/`))
    ).toStrictEqual([]);
  });

  it("leaves the price out when the target Wishlist has another currency", async () => {
    const { owner, target, wish } = await twoWishlists("USD");

    await expect(copied(owner, wish.id, target.id)).resolves.toMatchObject({
      price: null,
      title: "A book",
    });
  });

  it("copies an archived Wish as a live one, leaving it archived", async () => {
    const { owner, source, target, wish } = await twoWishlists();
    await callAs(handler, owner, "POST", `/wishes/${wish.id}/archive`, {
      reason: "Received",
    });

    const copy = await copied(owner, wish.id, target.id);

    await expect(wishesOf(owner, target.id)).resolves.toStrictEqual([copy]);
    await expect(historyOf(owner, target.id)).resolves.toStrictEqual([]);
    await expect(historyOf(owner, source.id)).resolves.toMatchObject([
      { archiveReason: "Received", id: wish.id },
    ]);
  });

  it("brings no Reservation nor Contribution along, and keeps the source's", async () => {
    const { owner, source, target, wish } = await twoWishlists();
    const friend = await signUpNext(handler, "giver");
    await befriendUsers(handler, owner, friend);
    await callAs(handler, friend, "POST", `/wishes/${wish.id}/reservation`, {
      comment: "Got it",
      openToSharing: false,
    });

    const copy = await copied(owner, wish.id, target.id);

    const seen = async (wishlistId: string) =>
      await bodyOf(
        OpenedFriendWishlist,
        callAs(
          handler,
          friend,
          "GET",
          `/friends/${owner.handle}/wishlists/${wishlistId}`
        )
      );

    const targetSeen = await seen(target.id);
    const sourceList = await seen(source.id);
    const [copySeen] = targetSeen.wishlist.wishes;
    const [sourceSeen] = sourceList.wishlist.wishes;
    expect(copySeen).toMatchObject({ id: copy.id, reservation: null });
    expect(sourceSeen?.reservation).toMatchObject({
      comment: "Got it",
      isMine: true,
    });
  });

  it("refuses a target Wishlist the caller does not own, no longer has, or that holds the Wish", async () => {
    const { owner, source, wish } = await twoWishlists();
    const stranger = await signUpNext(handler, "stranger");
    const theirs = await createWishlist(handler, stranger);
    const deleted = await createWishlist(handler, owner, { name: "Gone" });
    await callAs(handler, owner, "DELETE", `/wishlists/${deleted.id}`);

    const refusals = await Promise.all(
      [theirs.id, deleted.id, NO_ID, source.id].map(
        async (wishlistId) =>
          await refusalOf(copyRequest(owner, wish.id, wishlistId))
      )
    );

    expect(refusals).toStrictEqual(
      Array.from({ length: 4 }, () => ({
        status: 404,
        tag: "WishlistNotFound",
      }))
    );

    await expect(wishesOf(stranger, theirs.id)).resolves.toStrictEqual([]);
  });

  it("refuses a Wish the caller does not own, or no longer has", async () => {
    const { owner, target, wish } = await twoWishlists();
    const stranger = await signUpNext(handler, "stranger");
    const theirs = await createWishlist(handler, stranger);
    const gone = await addWish(handler, owner, target.id);
    await callAs(handler, owner, "DELETE", `/wishes/${gone.id}`);

    await expect(
      refusalOf(copyRequest(stranger, wish.id, theirs.id))
    ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
    await expect(
      refusalOf(copyRequest(owner, gone.id, target.id))
    ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
  });
});

describe("POST /api/wishes/:id/copy when the store fails to copy the picture", () => {
  const failing = recordedFiles({ failCopies: true });

  const broken = testApp(withFlagsOn(["copy-wish"]), {
    files: failing.layer,
  });

  it("copies nothing, and leaves no stored picture behind", async () => {
    const owner = await signUpNext(broken, "copier");
    const source = await createWishlist(broken, owner);
    const target = await createWishlist(broken, owner, { name: "Christmas" });
    const wish = await addWish(broken, owner, source.id, book);
    const sourceUrl = await setWishPicture(broken, owner, wish.id);

    await expect(
      statusOf(
        callAs(broken, owner, "POST", `/wishes/${wish.id}/copy`, {
          wishlistId: target.id,
        })
      )
    ).resolves.toBe(500);
    await expect(
      bodyOf(
        Schema.Array(OwnedWish),
        callAs(broken, owner, "GET", `/wishlists/${target.id}/wishes`)
      )
    ).resolves.toStrictEqual([]);
    expect([...failing.held]).toStrictEqual([keyIn(sourceUrl)]);
  });
});

const notificationsOf = async (user: TestUser) =>
  await bodyOf(
    Schema.Array(Notification),
    callAs(handler, user, "GET", "/notifications")
  );

const friendAndMe = async () => {
  const friend = await signUpNext(handler, "friend");
  const me = await signUpNext(handler, "copier");
  await befriendUsers(handler, friend, me);
  const theirs = await createWishlist(handler, friend);
  const mine = await createWishlist(handler, me, { name: "Mine" });
  const wish = await addWish(handler, friend, theirs.id, book);

  return { friend, me, mine, theirs, wish };
};

const addSecret = async (
  adder: TestUser,
  owner: TestUser,
  wishlistId: string
) =>
  await bodyOf(
    FriendSecretWish,
    callAs(
      handler,
      adder,
      "POST",
      `/friends/${owner.handle}/wishlists/${wishlistId}/secret-wishes`,
      { ...book, reserve: false, title: "A secret" }
    ),
    HTTP_CREATED
  );

describe("POST /api/wishes/:id/copy of a Friend's Wish", () => {
  it("adds its title, link and price to my Wishlist, never its note; the Friend's Wishlist and Notifications stay as they were", async () => {
    const { friend, me, mine, theirs, wish } = await friendAndMe();
    const toldBefore = await notificationsOf(friend);

    const copy = await copied(me, wish.id, mine.id);

    expect(copy).toMatchObject({
      note: null,
      price: 1999,
      title: "A book",
      url: "https://example.com/book",
    });
    await expect(wishesOf(me, mine.id)).resolves.toStrictEqual([copy]);
    await expect(wishesOf(friend, theirs.id)).resolves.toStrictEqual([wish]);
    await expect(notificationsOf(friend)).resolves.toStrictEqual(toldBefore);
  });

  it("leaves the price out when my Wishlist has another currency", async () => {
    const { me, wish } = await friendAndMe();
    const dollars = await createWishlist(handler, me, { currency: "USD" });

    await expect(copied(me, wish.id, dollars.id)).resolves.toMatchObject({
      price: null,
    });
  });

  it("gives the copy a stored picture of its own, the same as the Friend's", async () => {
    const { friend, me, mine, wish } = await friendAndMe();
    const sourceUrl = await setWishPicture(handler, friend, wish.id);

    const copy = await copied(me, wish.id, mine.id);

    const hash = sourceUrl.split("/").at(-1);
    expect(copy.pictureUrl).toBe(`${FILES_URL}/wish/${copy.id}/${hash}`);
    expect(files.held).toContain(keyIn(copy.pictureUrl));
  });

  it("keeps my Reservation on the Friend's Wish, and the copy has none", async () => {
    const { friend, me, mine, wish } = await friendAndMe();
    await callAs(handler, me, "POST", `/wishes/${wish.id}/reservation`, {
      comment: "Got it",
      openToSharing: false,
    });

    await copied(me, wish.id, mine.id);

    await expect(
      reservationSeenBy(handler, me, friend.handle, wish.id)
    ).resolves.toMatchObject({ comment: "Got it", isMine: true });
  });

  it("copies a Secret Wish I see, another Friend's or mine", async () => {
    const { friend, me, mine, theirs } = await friendAndMe();
    const other = await signUpNext(handler, "other");
    await befriendUsers(handler, friend, other);
    const othersSecret = await addSecret(other, friend, theirs.id);
    const mySecret = await addSecret(me, friend, theirs.id);

    const copies = [
      await copied(me, othersSecret.id, mine.id),
      await copied(me, mySecret.id, mine.id),
    ];

    expect(copies).toMatchObject([
      { note: null, title: "A secret" },
      { note: null, title: "A secret" },
    ]);
  });

  it.each([
    [
      "outside its Wishlist's Audience",
      async () => {
        const { friend, me, mine, theirs, wish } = await friendAndMe();

        await callAs(
          handler,
          friend,
          "PUT",
          `/wishlists/${theirs.id}/audience`,
          {
            audience: { kind: "only-me" },
          }
        );

        return await copyRequest(me, wish.id, mine.id);
      },
    ],
    [
      "archived by its Owner",
      async () => {
        const { friend, me, mine, wish } = await friendAndMe();

        await callAs(handler, friend, "POST", `/wishes/${wish.id}/archive`, {
          reason: "Received",
        });

        return await copyRequest(me, wish.id, mine.id);
      },
    ],
    [
      "once our Friendship ended",
      async () => {
        const { friend, me, mine, wish } = await friendAndMe();

        await callAs(handler, me, "DELETE", `/friends/${friend.handle}`);

        return await copyRequest(me, wish.id, mine.id);
      },
    ],
    [
      "of a User who is not my Friend",
      async () => {
        const { wish } = await friendAndMe();
        const stranger = await signUpNext(handler, "stranger");
        const strangers = await createWishlist(handler, stranger);

        return await copyRequest(stranger, wish.id, strangers.id);
      },
    ],
    [
      "added in secret to my own Wishlist",
      async () => {
        const { friend, me, mine } = await friendAndMe();
        const secret = await addSecret(friend, me, mine.id);
        const other = await createWishlist(handler, me, { name: "Other" });

        return await copyRequest(me, secret.id, other.id);
      },
    ],
    [
      "that does not exist",
      async () => {
        const { me, mine } = await friendAndMe();

        return await copyRequest(me, NO_ID, mine.id);
      },
    ],
  ])(
    "refuses a Wish %s with the WishNotFound of one that does not exist",
    async (_case, request) => {
      await expect(refusalOf(request())).resolves.toStrictEqual({
        status: 404,
        tag: "WishNotFound",
      });
    }
  );

  it("refuses another Wishlist of the Friend as the target", async () => {
    const { friend, me, wish } = await friendAndMe();

    const othersOfTheirs = await createWishlist(handler, friend, {
      name: "Theirs too",
    });

    await expect(
      refusalOf(copyRequest(me, wish.id, othersOfTheirs.id))
    ).resolves.toStrictEqual({ status: 404, tag: "WishlistNotFound" });
    await expect(wishesOf(friend, othersOfTheirs.id)).resolves.toStrictEqual(
      []
    );
  });
});

describe("POST /api/wishes/:id/copy with the copy-wish Feature flag off", () => {
  const flagOff = testApp();

  it("answers 404 FeatureOff and copies nothing", async () => {
    const owner = await signUpNext(flagOff, "copier");
    const source = await createWishlist(flagOff, owner);
    const target = await createWishlist(flagOff, owner, { name: "Christmas" });
    const wish = await addWish(flagOff, owner, source.id, book);

    await expect(
      refusalOf(
        callAs(flagOff, owner, "POST", `/wishes/${wish.id}/copy`, {
          wishlistId: target.id,
        })
      )
    ).resolves.toStrictEqual({ status: 404, tag: "FeatureOff" });
    await expect(
      bodyOf(
        Schema.Array(OwnedWish),
        callAs(flagOff, owner, "GET", `/wishlists/${target.id}/wishes`)
      )
    ).resolves.toStrictEqual([]);
  });
});
