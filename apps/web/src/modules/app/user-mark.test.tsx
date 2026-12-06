import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { UserMark } from "#/modules/app/user-mark.tsx";

const picturesOf = async (
  ...userIds: readonly string[]
): Promise<readonly string[]> => {
  const marks = userIds.map((userId, index) => ({
    testId: `mark-${index}`,
    userId,
  }));

  await render(
    <>
      {marks.map(({ testId, userId }) => (
        <UserMark
          data-testid={testId}
          key={testId}
          pictureHash={null}
          userId={userId}
        />
      ))}
    </>
  );

  return await Promise.all(
    marks.map(async ({ testId }) => {
      const picture = page.getByTestId(testId).getByRole("presentation");

      await expect.element(picture).toBeInTheDocument();

      return picture.element().getAttribute("src") ?? "";
    })
  );
};

const svgOf = (src: string): string =>
  decodeURIComponent(src.slice(src.indexOf(",") + 1));

describe(UserMark, () => {
  it("shows a decorative generated picture", async () => {
    await render(
      <UserMark data-testid="mark" pictureHash={null} userId="user-1" />
    );

    const picture = page.getByTestId("mark").getByRole("presentation");
    await expect.element(picture).toHaveAttribute("alt", "");
    await expect
      .element(picture)
      .toHaveAttribute("src", expect.stringMatching(/^data:image\/svg\+xml/u));
  });

  it("gives the same User the same picture on every render", async () => {
    const [first, second] = await picturesOf("user-1", "user-1");

    expect(first).toBe(second);
  });

  it("gives two Users different pictures", async () => {
    const [ada, grace] = await picturesOf("user-1", "user-2");

    expect(ada).not.toBe(grace);
  });

  it("draws in the browser the picture the server draws", async () => {
    const [src = ""] = await picturesOf("user-1");

    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(src)
    );

    const sha256 = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");

    // The value `sprout-picture.test.ts` checks on Node.
    expect(sha256).toBe(
      "7fb59884e5f66d0ae748859601393496d371cf7d0c092725c9c019dfea123d6b"
    );
  });

  it("loads the Profile picture from the URL of its hash", async () => {
    await render(
      <UserMark
        data-testid="mark"
        pictureHash="0123abcd"
        userId="0196f0c4-0000-7000-8000-000000000002"
      />
    );

    expect(
      page.getByTestId("mark").element().querySelector('img[src^="/api/"]')
    ).toHaveAttribute(
      "src",
      "/api/users/0196f0c4-0000-7000-8000-000000000002/picture/0123abcd"
    );
  });

  it("keeps the generated picture when the Profile picture fails to load", async () => {
    // The test server has no picture: the request fails.
    await render(
      <>
        <UserMark data-testid="without" pictureHash={null} userId="user-1" />
        <UserMark data-testid="with" pictureHash="gone" userId="user-1" />
      </>
    );

    const without = page.getByTestId("without").getByRole("presentation");
    await expect.element(without).toBeInTheDocument();
    await expect
      .element(page.getByTestId("with"))
      .toHaveAttribute("data-loading-status", "error");
    await expect
      .element(page.getByTestId("with").getByRole("presentation"))
      .toHaveAttribute("src", without.element().getAttribute("src") ?? "");
  });

  it("draws a still picture that fetches nothing", async () => {
    const [src = ""] = await picturesOf("user-1");
    const svg = svgOf(src);

    expect(svg).toMatch(/^<svg/u);
    expect(svg).not.toMatch(/<animate|@keyframes|animation/u);
    // Its licence names URLs as text; every reference points inside the SVG.
    expect(svg).toMatch(/href="#/u);
    expect(svg).not.toMatch(/(?:href|src)="(?!#)|url\((?!#)|@import/u);
  });

  it("paints its mark in the Christmas theme's colors while its Feature flag is on", async () => {
    const [src = ""] = await picturesOf("user-1");
    const picture = document.querySelector(`img[src="${src}"]`);

    const background = (): string =>
      picture === null ? "" : getComputedStyle(picture).backgroundColor;

    const usual = background();

    onTestFinished(() => {
      delete document.documentElement.dataset.christmasTheme;
    });
    document.documentElement.dataset.christmasTheme = "";

    expect(usual).toMatch(/^oklch\(.* 267\)$/u);
    expect(background()).toMatch(/^oklch\(.* 22\)$/u);
  });
});
