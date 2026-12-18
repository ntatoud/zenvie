import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { ArchivedWish } from "@zenvie/contracts/wishlists/archived-wish";
import { OpenedFriendWishlist } from "@zenvie/contracts/wishlists/friend-wishlist";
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
