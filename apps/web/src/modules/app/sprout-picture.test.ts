import { createHash } from "node:crypto";

import { describe, expect, it } from "vite-plus/test";

import { sproutPicture } from "#/modules/app/sprout-picture.ts";

const USER_1_PICTURE_SHA256 =
  "7fb59884e5f66d0ae748859601393496d371cf7d0c092725c9c019dfea123d6b";

describe(sproutPicture, () => {
  it("draws on the server the picture the browser draws", () => {
    const sha256 = createHash("sha256")
      .update(sproutPicture("user-1").src)
      .digest("hex");

    expect(sha256).toBe(USER_1_PICTURE_SHA256);
  });

  it("leaves the background to the page, which paints the theme's mark", () => {
    const { src } = sproutPicture("user-1");
    const svg = decodeURIComponent(src.slice(src.indexOf(",") + 1));

    expect(svg).not.toMatch(/<rect[^>]*fill=/u);
  });

  it("spreads Users over the four marks", () => {
    const marks = new Set(
      Array.from(
        { length: 40 },
        (_, index) => sproutPicture(`user-${index}`).mark
      )
    );

    expect(marks).toStrictEqual(
      new Set(["mark-1", "mark-2", "mark-3", "mark-4"])
    );
  });
});
