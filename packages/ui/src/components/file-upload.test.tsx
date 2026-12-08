import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import {
  FileUpload,
  FileUploadDropzone,
  FileUploadTrigger,
} from "@zenvie/ui/file-upload";
import { elementOf, slot } from "@zenvie/ui/testing/dom";

type OnValueChange = NonNullable<
  React.ComponentProps<typeof FileUpload>["onValueChange"]
>;

const png = new File(["png"], "kite.png", { type: "image/png" });

describe("the FileUpload", () => {
  it("takes a file from its picker, named by its trigger", async () => {
    expect.hasAssertions();

    const onValueChange = vi.fn<OnValueChange>();

    await render(
      <FileUpload accept="image/*" onValueChange={onValueChange}>
        <FileUploadDropzone>
          <FileUploadTrigger>Choose an image</FileUploadTrigger>
        </FileUploadDropzone>
      </FileUpload>
    );

    await expect
      .element(page.getByRole("button", { name: "Choose an image" }))
      .toBeVisible();
    await page
      .elementLocator(
        elementOf(HTMLInputElement, slot("file-input").querySelector("input"))
      )
      .upload(png);

    expect(onValueChange).toHaveBeenLastCalledWith([png], expect.anything());
  });

  it("asks phones for a camera when it captures", async () => {
    expect.hasAssertions();

    await render(
      <FileUpload accept="image/*" capture="environment">
        <FileUploadTrigger>Take a photo</FileUploadTrigger>
      </FileUpload>
    );

    expect(
      slot("file-input").querySelector("input")?.getAttribute("capture")
    ).toBe("environment");
  });
});
