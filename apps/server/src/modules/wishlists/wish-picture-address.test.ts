import { Schema } from "effect";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { WishPictureUrl } from "@zenvie/contracts/wishlists/wish-picture";

import { PictureCopier } from "#/modules/files/index.ts";
import {
  addWish,
  bodyOf,
  callAs,
  createWishlist,
  FILES_URL,
  recordedFiles,
  refusalOf,
  signUpNext,
  testApp,
  wishPicturePath,
} from "#/test/harness.ts";
import type { TestUser } from "#/test/harness.ts";

const files = recordedFiles();

const handler = testApp(undefined, {
  files: files.layer,
  pictureCopier: PictureCopier.within("2 seconds"),
});

const SHOP = "https://shop.example";

const PRIVATE_ADDRESSES = [
  "http://10.0.0.8/bike.png",
  "http://127.0.0.1:3000/bike.png",
  "http://169.254.169.254/latest/meta-data",
  "http://[::1]/bike.png",
  "http://[::ffff:7f00:1]/bike.png",
  "http://[fd00::8]/bike.png",
];

const PUBLIC_ADDRESSES = [
  "http://151.101.2.208/bike.png",
  "http://[2a04:4e42::720]/bike.png",
];

const FETCH_LIMIT = 5_242_880;

const LARGE_SIDE = 2400;

const SMALL_SIDE = 1600;

const photo = await sharp({
  create: {
    background: "#3366cc",
    channels: 3,
    height: SMALL_SIDE,
    width: LARGE_SIDE,
  },
})
  .png()
  .toBuffer();

const image = (bytes: Uint8Array, contentType = "image/png") =>
  new HttpResponse(new Uint8Array(bytes), {
    headers: { "content-type": contentType },
  });

const redirectTo = (location: string) =>
  new HttpResponse(null, { headers: { location }, status: 302 });

const privateHits: string[] = [];

const source = setupServer(
  http.get(`${SHOP}/bike.png`, () => image(photo)),
  http.get(
    `${SHOP}/missing.png`,
    () => new HttpResponse(null, { status: 404 })
  ),
  http.get(`${SHOP}/page.html`, () =>
    HttpResponse.html("<p>Not a picture</p>")
  ),
  http.get(`${SHOP}/broken.png`, () => image(new Uint8Array([1, 2, 3]))),
  http.get(`${SHOP}/huge.png`, () => image(new Uint8Array(FETCH_LIMIT + 1))),
  http.get(`${SHOP}/slow.png`, async () => {
    await delay("infinite");

    return image(photo);
  }),
  http.get(`${SHOP}/moved.png`, () => redirectTo(`${SHOP}/bike.png`)),
  http.get(`${SHOP}/to-metadata`, () =>
    redirectTo("http://169.254.169.254/latest/meta-data")
  ),
  ...PUBLIC_ADDRESSES.map((address) => http.get(address, () => image(photo))),
  ...PRIVATE_ADDRESSES.map((address) =>
    http.get(address, ({ request }) => {
      privateHits.push(request.url);

      return image(photo);
    })
  )
);

const ownWish = async () => {
  const owner = await signUpNext(handler, "address");
  const { id: wishlistId } = await createWishlist(handler, owner);
  const { id: wishId } = await addWish(handler, owner, wishlistId);

  return { owner, wishId, wishlistId };
};

const copy = async (owner: TestUser, wishId: string, address: string) =>
  await callAs(handler, owner, "PUT", `${wishPicturePath(wishId)}/address`, {
    address,
  });

const pictureUrlsOf = async (owner: TestUser, wishlistId: string) => {
  const wishes = await bodyOf(
    Schema.Array(OwnedWish),
    callAs(handler, owner, "GET", `/wishlists/${wishlistId}/wishes`)
  );

  return wishes.map(({ pictureUrl }) => pictureUrl);
};

const storedOf = (wishId: string) =>
  files.stored.filter(({ key }) => key.startsWith(`wish/${wishId}/`));

const expectNotCopied = async (address: string) => {
  const { owner, wishId, wishlistId } = await ownWish();

  await expect(refusalOf(copy(owner, wishId, address))).resolves.toStrictEqual({
    status: 422,
    tag: "PictureNotCopied",
  });
  await expect(pictureUrlsOf(owner, wishlistId)).resolves.toStrictEqual([null]);
  expect(storedOf(wishId)).toStrictEqual([]);
};

describe("/api/wishes/:id/picture/address, a Wish picture from an address", () => {
  beforeAll(() => {
    source.listen({ onUnhandledFrame: "error" });
  });

  afterAll(() => {
    source.close();
  });

  it("copies the picture, fitted inside 1200×1200 as a WebP, and the Wish answers its URL", async () => {
    const { owner, wishId, wishlistId } = await ownWish();

    const { pictureUrl } = await bodyOf(
      WishPictureUrl,
      copy(owner, wishId, `${SHOP}/bike.png`)
    );

    const [stored] = storedOf(wishId);
    const metadata = await sharp(stored?.bytes).metadata();

    expect(pictureUrl).toBe(`${FILES_URL}/${stored?.key}`);
    expect(stored?.contentType).toBe("image/webp");
    expect(metadata).toMatchObject({
      format: "webp",
      height: 800,
      width: 1200,
    });
    await expect(pictureUrlsOf(owner, wishlistId)).resolves.toStrictEqual([
      pictureUrl,
    ]);
  });

  it("follows a redirect to a public address", async () => {
    const { owner, wishId } = await ownWish();

    const response = await copy(owner, wishId, `${SHOP}/moved.png`);

    expect(response.status).toBe(200);
  });

  it.each(PUBLIC_ADDRESSES)(
    "copies from the public IP address %s",
    async (address) => {
      const { owner, wishId } = await ownWish();

      const response = await copy(owner, wishId, address);

      expect(response.status).toBe(200);
    }
  );

  it.each([
    ["a 404", `${SHOP}/missing.png`],
    ["a page that is not an image", `${SHOP}/page.html`],
    ["an image type over bytes no image decodes", `${SHOP}/broken.png`],
    ["a body over 5 MB", `${SHOP}/huge.png`],
    ["a source slower than the time limit", `${SHOP}/slow.png`],
    ["a redirect to a private address", `${SHOP}/to-metadata`],
  ])("keeps the Wish without a picture for %s", async (_case, address) => {
    await expect(expectNotCopied(address)).resolves.toBeUndefined();
  });

  it.each(PRIVATE_ADDRESSES)(
    "never fetches the private address %s",
    async (address) => {
      await expectNotCopied(address);

      expect(privateHits).toStrictEqual([]);
    }
  );

  it("answers 404 for another User's Wish, fetching nothing", async () => {
    const { wishId } = await ownWish();
    const stranger = await signUpNext(handler, "address");

    await expect(
      refusalOf(copy(stranger, wishId, `${SHOP}/bike.png`))
    ).resolves.toStrictEqual({ status: 404, tag: "WishNotFound" });
    expect(storedOf(wishId)).toStrictEqual([]);
  });
});
