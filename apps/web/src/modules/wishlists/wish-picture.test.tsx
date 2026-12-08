import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import {
  fileInputOf,
  photo,
  renderRoutes,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { SentRequest } from "#/lib/test-utils.tsx";
import { webpBytesOf } from "#/modules/account/crop-to-webp.ts";
import { OwnedWishlist } from "#/modules/wishlists/owned-wishlist.tsx";

const wishlist = Schema.decodeUnknownSync(Wishlist)({
  audience: { kind: "all-friends" },
  createdAt: new Date(),
  currency: "EUR",
  eventDate: null,
  id: "0196f0c4-0000-7000-8000-00000000000a",
  name: "Birthday",
});

const ADDED_ID = "0196f0c4-0000-7000-8000-000000000b03";

const PICTURE_URL = "/pictures/placeholder.webp";

const kite = {
  contentUpdatedAt: "2026-11-30T10:00:00.000Z",
  createdAt: "2026-11-30T10:00:00.000Z",
  id: "0196f0c4-0000-7000-8000-000000000b01",
  note: null,
  pictureUrl: PICTURE_URL,
  price: null,
  title: "A kite",
  url: null,
};

const BIKE_ADDRESS = "https://shop.example/bike.jpg";

const serve = (wishes: readonly (typeof kite)[], { copies = true } = {}) =>
  stubApi(({ method, path }) => {
    if (path.endsWith("/history")) {
      return { body: [], status: 200 };
    }

    if (path.endsWith("/picture/address")) {
      return copies
        ? { body: { pictureUrl: PICTURE_URL }, status: 200 }
        : { body: { _tag: "PictureNotCopied" }, status: 422 };
    }

    if (path.endsWith("/picture")) {
      return method === "DELETE"
        ? { status: 204 }
        : { body: { pictureUrl: PICTURE_URL }, status: 200 };
    }

    if (method === "POST") {
      return {
        body: { ...kite, id: ADDED_ID, pictureUrl: null, title: "A boat" },
        status: 201,
      };
    }

    return method === "PUT"
      ? { body: kite, status: 200 }
      : { body: wishes, status: 200 };
  });

const renderSection = async () =>
  await renderRoutes(
    { "/": () => <OwnedWishlist wishlist={wishlist} /> },
    { toasts: true }
  );

const dialog = () => page.getByRole("dialog");

const pickPicture = async (file: File) => {
  await fileInputOf(
    dialog().getByRole("button", { name: "Add a picture" })
  ).upload(file);
};

const uploadOf = (sent: readonly SentRequest[]) =>
  sent.find(
    ({ method, path }) => method === "PUT" && path.endsWith("/picture")
  );

const sizeOf = async (upload?: SentRequest) => {
  const blob = upload?.body instanceof Blob ? upload.body : new Blob();
  const bitmap = await createImageBitmap(blob);

  return { height: bitmap.height, type: blob.type, width: bitmap.width };
};

describe("a Wish picture, from the Wish form", () => {
  it("fits a picked photo inside 1200×1200 as a WebP, and sends it once the Wish is added", async () => {
    const sent = serve([]);
    await renderSection();

    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await dialog().getByRole("textbox", { name: "Title" }).fill("A boat");
    await pickPicture(await photo(2400, 1600));
    await expect
      .element(dialog().getByRole("img", { name: "The Wish's picture" }))
      .toBeVisible();
    await dialog().getByRole("button", { exact: true, name: "Add" }).click();

    await expect
      .poll(() => uploadOf(sent)?.path)
      .toBe(`/api/wishes/${ADDED_ID}/picture`);
    await expect(sizeOf(uploadOf(sent))).resolves.toStrictEqual({
      height: 800,
      type: "image/webp",
      width: 1200,
    });
    expect(sent.map(({ method }) => method)).toStrictEqual(["POST", "PUT"]);
  });

  it("sends a pasted address for the server to copy once the Wish is added, never loading it", async () => {
    const sent = serve([]);
    await renderSection();

    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await dialog().getByRole("textbox", { name: "Title" }).fill("A boat");
    await dialog()
      .getByRole("textbox", { name: "Or its address on the web (optional)" })
      .fill(` ${BIKE_ADDRESS} `);
    await dialog().getByRole("button", { exact: true, name: "Add" }).click();

    await expect
      .poll(() => sent.at(-1))
      .toStrictEqual({
        body: { address: BIKE_ADDRESS },
        method: "PUT",
        path: `/api/wishes/${ADDED_ID}/picture/address`,
      });
    expect(sent.map(({ method }) => method)).toStrictEqual(["POST", "PUT"]);
    expect(document.querySelector(`img[src="${BIKE_ADDRESS}"]`)).toBeNull();
  });

  it("drops a pasted address for a picture picked after it", async () => {
    const sent = serve([]);
    await renderSection();

    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await dialog().getByRole("textbox", { name: "Title" }).fill("A boat");

    const address = dialog().getByRole("textbox", {
      name: "Or its address on the web (optional)",
    });

    await address.fill(BIKE_ADDRESS);
    await pickPicture(await photo(400, 300));
    await expect.element(address).toHaveValue("");
    await dialog().getByRole("button", { exact: true, name: "Add" }).click();

    await expect
      .poll(() => uploadOf(sent)?.path)
      .toBe(`/api/wishes/${ADDED_ID}/picture`);
  });

  it("says the picture could not be copied, the Wish saved, when the server refuses the address", async () => {
    serve([], { copies: false });
    await renderSection();

    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await dialog().getByRole("textbox", { name: "Title" }).fill("A boat");
    await dialog()
      .getByRole("textbox", { name: "Or its address on the web (optional)" })
      .fill(BIKE_ADDRESS);
    await dialog().getByRole("button", { exact: true, name: "Add" }).click();

    await expect
      .element(
        page.getByText(
          "The Wish is saved, but its picture could not be copied from that address. Edit it to try another one."
        )
      )
      .toBeVisible();
    await expect.element(dialog()).not.toBeInTheDocument();
  });

  it("takes a photo with the back camera on a phone, and sends it once the Wish is added", async () => {
    const sent = serve([]);
    await renderSection();

    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await dialog().getByRole("textbox", { name: "Title" }).fill("A boat");

    const camera = fileInputOf(
      dialog().getByRole("button", {
        includeHidden: true,
        name: "Take a photo",
      })
    );

    await expect.element(camera).toHaveAttribute("capture", "environment");
    await camera.upload(await photo(400, 300));
    await dialog().getByRole("button", { exact: true, name: "Add" }).click();

    await expect
      .poll(() => uploadOf(sent)?.path)
      .toBe(`/api/wishes/${ADDED_ID}/picture`);
  });

  it("keeps a small photo's own size", async () => {
    const sent = serve([]);
    await renderSection();

    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await dialog().getByRole("textbox", { name: "Title" }).fill("A boat");
    await pickPicture(await photo(300, 500, "image/jpeg"));
    await dialog().getByRole("button", { exact: true, name: "Add" }).click();

    await expect.poll(() => uploadOf(sent)).toBeDefined();
    await expect(sizeOf(uploadOf(sent))).resolves.toStrictEqual({
      height: 500,
      type: "image/webp",
      width: 300,
    });
  });

  it("lowers the quality where the canvas encodes PNG only, as Safari's", async () => {
    const side = 400;
    const canvas = new OffscreenCanvas(side, side);
    const context = canvas.getContext("2d");

    if (context === null) {
      throw new Error("No 2D context");
    }

    const noise = context.createImageData(side, side);

    for (const index of noise.data.keys()) {
      noise.data[index] = (index * 7919) % 256;
    }

    context.putImageData(noise, 0, 0);

    const png = await canvas.convertToBlob({ type: "image/png" });

    const [high, low] = await Promise.all([
      webpBytesOf(png, context, 0.85),
      webpBytesOf(png, context, 0.4),
    ]);

    expect(low.length).toBeLessThan(high.length);
  });

  it("removes the picture of a Wish on Save", async () => {
    const sent = serve([kite]);
    await renderSection();

    await page.getByRole("button", { name: "A kite" }).click();
    await dialog().getByRole("button", { exact: true, name: "Edit" }).click();
    await dialog().getByRole("button", { name: "Remove" }).click();

    await expect
      .element(dialog().getByRole("img", { name: "The Wish's picture" }))
      .not.toBeInTheDocument();
    await dialog().getByRole("button", { name: "Save" }).click();

    await expect
      .poll(() =>
        sent.find(
          ({ method, path }) =>
            method === "DELETE" && path === `/api/wishes/${kite.id}/picture`
        )
      )
      .toBeDefined();
  });

  it("removes the picture on Save when Remove follows a pasted address", async () => {
    const sent = serve([kite]);
    await renderSection();

    await page.getByRole("button", { name: "A kite" }).click();
    await dialog().getByRole("button", { exact: true, name: "Edit" }).click();

    const address = dialog().getByRole("textbox", {
      name: "Or its address on the web (optional)",
    });

    await address.fill(BIKE_ADDRESS);
    await dialog().getByRole("button", { name: "Remove" }).click();
    await expect.element(address).toHaveValue("");
    await dialog().getByRole("button", { name: "Save" }).click();

    await expect
      .poll(() => sent.at(-1))
      .toMatchObject({
        method: "DELETE",
        path: `/api/wishes/${kite.id}/picture`,
      });
  });

  it("sends no picture request when the picture is left as it is", async () => {
    const sent = serve([kite]);
    await renderSection();

    await page.getByRole("button", { name: "A kite" }).click();
    await dialog().getByRole("button", { exact: true, name: "Edit" }).click();
    await dialog().getByRole("button", { name: "Save" }).click();

    await expect
      .element(page.getByRole("button", { name: "Save" }))
      .not.toBeInTheDocument();
    expect(sent.map(({ method, path }) => `${method} ${path}`)).toStrictEqual([
      `PUT /api/wishes/${kite.id}`,
    ]);
  });

  it("refuses a file that is not an image before reading it", async () => {
    serve([]);
    await renderSection();

    await page.getByRole("button", { name: "Add a Wish" }).first().click();
    await pickPicture(
      new File(["not an image"], "notes.txt", { type: "text/plain" })
    );

    await expect
      .element(dialog().getByRole("alert"))
      .toHaveTextContent("Pick a JPEG, PNG or WebP image.");
  });

  it("shows a Wish's picture on its card, framed whole", async () => {
    serve([kite]);
    await renderSection();

    await expect
      .poll(() =>
        document
          .querySelector(`img[src="${PICTURE_URL}"]`)
          ?.classList.contains("object-contain")
      )
      .toBe(true);
  });
});
