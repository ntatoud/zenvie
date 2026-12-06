import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { stubApi } from "#/lib/test-utils.tsx";
import {
  ada,
  renderAccountPage,
} from "#/modules/account/testing/render-account-page.tsx";

const NEW_HASH = "5f2b9c0e1d3a4b6c7d8e9f0a1b2c3d4e";

const pictured = { ...ada, pictureHash: "0a1b2c3d4e5f60718293a4b5c6d7e8f9" };

// The WebP encoder fetches its WebAssembly where the canvas encodes none.
const servePicture = (status = 200) =>
  stubApi(
    ({ method }) => {
      if (status !== 200) {
        return { status };
      }

      return method === "DELETE"
        ? { status: 204 }
        : { body: { pictureHash: NEW_HASH }, status: 200 };
    },
    { passThrough: (path) => path !== "/api/me/picture" }
  );

const blobOf = (upload?: { readonly body?: unknown }) =>
  upload?.body instanceof Blob ? upload.body : new Blob();

const photo = async (width: number, height: number, type = "image/png") => {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");

  if (context === null) {
    throw new Error("No 2D context");
  }

  context.fillStyle = "#7c3aed";
  context.fillRect(0, 0, width, height);

  const blob = await canvas.convertToBlob({ type });

  return new File([blob], "photo", { type });
};

const heavy = (bytes: number) =>
  new File([new Uint8Array(bytes)], "heavy.png", { type: "image/png" });

const fileInput = () => page.getByLabelText("Image for your Profile picture");

const pick = async (file: File) => {
  await fileInput().upload(file);
};

const dialog = () => page.getByRole("dialog");

const editMenu = () =>
  page.getByRole("button", { name: "Edit your Profile picture" });

const confirmation = () => page.getByRole("alertdialog");

const askToRemove = async () => {
  await editMenu().click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await expect
    .element(confirmation().getByText("Remove your Profile picture?"))
    .toBeVisible();
};

const confirmRemove = () =>
  confirmation().getByRole("button", { name: "Remove" });

const save = () => dialog().getByRole("button", { name: "Save" });

const pickAndCrop = async (file: File) => {
  await pick(file);
  await expect
    .element(dialog().getByLabelText("Crop area"))
    .toHaveAttribute("aria-valuetext");
};

const markOf = () =>
  page.getByRole("region", { name: "Profile" }).getByTestId("profile-picture");

const pictureOf = (mark: ReturnType<typeof markOf>) =>
  mark.element().querySelector('img[src^="/api/"]');

describe("the Account page, its Profile picture", () => {
  it("shows the generated picture when the User has none", async () => {
    servePicture();
    await renderAccountPage();

    await expect.element(markOf().getByRole("presentation")).toBeVisible();
    expect(pictureOf(markOf())).toBeNull();
  });

  it("crops the picked photo, sends it as a 256×256 WebP, and shows the new picture", async () => {
    const sent = servePicture();
    await renderAccountPage();

    await pickAndCrop(await photo(800, 600));
    await save().click();

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect
      .poll(() => pictureOf(markOf())?.getAttribute("src"))
      .toBe(
        `/api/users/0196f0c4-0000-7000-8000-000000000001/picture/${NEW_HASH}`
      );

    const [upload] = sent;
    const bitmap = await createImageBitmap(blobOf(upload));
    expect({
      contentType: upload?.contentType,
      height: bitmap.height,
      method: upload?.method,
      sent: sent.length,
      type: blobOf(upload).type,
      width: bitmap.width,
    }).toStrictEqual({
      contentType: "image/webp",
      height: 256,
      method: "PUT",
      sent: 1,
      type: "image/webp",
      width: 256,
    });
  });

  it("still sends a 256×256 WebP where the canvas encodes PNG only, as Safari's", async () => {
    const sent = servePicture();
    const picked = await photo(640, 480);
    // Safari's canvas answers a PNG when asked for a WebP.
    vi.spyOn(OffscreenCanvas.prototype, "convertToBlob").mockResolvedValue(
      new Blob([new Uint8Array(1)], { type: "image/png" })
    );
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    await renderAccountPage();

    await pickAndCrop(picked);
    await save().click();

    await expect.element(dialog()).not.toBeInTheDocument();

    const [upload] = sent;

    const bytes = new Uint8Array(await blobOf(upload).arrayBuffer());

    const bitmap = await createImageBitmap(
      new Blob([bytes], { type: "image/webp" })
    );

    expect({
      height: bitmap.height,
      magic: new TextDecoder().decode(bytes.subarray(8, 12)),
      width: bitmap.width,
    }).toStrictEqual({ height: 256, magic: "WEBP", width: 256 });
  });

  it("sends nothing on Cancel", async () => {
    const sent = servePicture();
    await renderAccountPage();

    await pickAndCrop(await photo(400, 400, "image/jpeg"));
    await dialog().getByRole("button", { name: "Cancel" }).click();

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(sent).toStrictEqual([]);
  });

  it("refuses a file over 5 MB before any dialog opens", async () => {
    const sent = servePicture();
    await renderAccountPage();

    await pick(heavy(5 * 1024 * 1024 + 1));

    await expect
      .element(page.getByText("This image is over 5 MB. Pick a smaller one."))
      .toBeVisible();
    await expect.element(dialog()).not.toBeInTheDocument();
    expect(sent).toStrictEqual([]);
  });

  it("refuses a file that is not a JPEG, a PNG or a WebP", async () => {
    servePicture();
    await renderAccountPage();

    await pick(await photo(100, 100, "image/gif"));

    await expect
      .element(page.getByText("Pick a JPEG, PNG or WebP image."))
      .toBeVisible();
    await expect.element(dialog()).not.toBeInTheDocument();
  });

  it("shows a failed upload above the footer, keeping the dialog open", async () => {
    servePicture(500);
    await renderAccountPage();

    await pickAndCrop(await photo(300, 300));
    await save().click();

    // The visible error, ahead of the form's screen-reader <output>.
    await expect
      .element(
        dialog()
          .getByText("Could not save your Profile picture. Try again.")
          .first()
      )
      .toBeVisible();
    expect(pictureOf(markOf())).toBeNull();
  });

  it("offers Change alone, no Edit menu, when the User has no picture", async () => {
    servePicture();
    await renderAccountPage();

    await expect
      .element(
        page.getByRole("button", { name: "Change your Profile picture" })
      )
      .toBeVisible();
    await expect.element(editMenu()).not.toBeInTheDocument();
  });

  it("offers Change and Remove, in red, in the Edit menu when the User has a picture", async () => {
    servePicture();
    await renderAccountPage(pictured);

    await editMenu().click();

    await expect
      .element(page.getByRole("menuitem", { name: "Change" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("menuitem", { name: "Remove" }))
      .toHaveAttribute("data-destructive");
  });

  it("asks before removing, and Cancel keeps the picture, sending nothing", async () => {
    const sent = servePicture();
    await renderAccountPage(pictured);

    await askToRemove();
    await confirmation().getByRole("button", { name: "Cancel" }).click();

    await expect.element(confirmation()).not.toBeInTheDocument();
    expect(sent).toStrictEqual([]);
    expect(pictureOf(markOf())).not.toBeNull();
  });

  it("removes the picture once confirmed, and shows the generated one", async () => {
    const sent = servePicture();
    await renderAccountPage(pictured);

    await askToRemove();
    await confirmRemove().click();

    await expect.element(confirmation()).not.toBeInTheDocument();
    await expect.element(editMenu()).not.toBeInTheDocument();
    expect(pictureOf(markOf())).toBeNull();
    await expect.element(markOf().getByRole("presentation")).toBeVisible();
    expect(sent.map(({ method }) => method)).toStrictEqual(["DELETE"]);
  });

  it("shows a failed removal as a message, keeping the question open and the picture", async () => {
    servePicture(500);
    await renderAccountPage(pictured);

    await askToRemove();
    await confirmRemove().click();

    await expect
      .element(
        confirmation().getByText(
          "Could not remove your Profile picture. Try again."
        )
      )
      .toBeVisible();
    expect(pictureOf(markOf())).not.toBeNull();
  });
});
