import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { WishCard, WishGrid } from "#/modules/wishlists/wish-card-body.tsx";
import type { WishContent } from "#/modules/wishlists/wish-card-body.tsx";

const wish = (id: string, title: string) =>
  ({
    id,
    imageUrl: null,
    note: null,
    pictureUrl: null,
    price: null,
    title,
    url: null,
  }) satisfies WishContent;

const SHORT = "Socks";
const WIDE = "A title long enough to take the whole row";

const renderGrid = async (wishes: readonly WishContent[]) =>
  await render(
    <WishGrid onOpen={() => {}} wishes={wishes}>
      {(shown) => <WishCard currency="EUR" wish={shown} />}
    </WishGrid>
  );

describe(WishGrid, () => {
  it("decorates the cell beside a lone short card, hidden from a screen reader", async () => {
    const { container } = await renderGrid([wish("a", SHORT), wish("b", WIDE)]);

    await expect.element(page.getByText(SHORT)).toBeVisible();
    expect(page.getByRole("listitem").elements()).toHaveLength(2);
    const decoration = container.querySelector("li[aria-hidden=true]");
    const short = page.getByRole("listitem").first().element();
    expect(decoration?.getBoundingClientRect().top).toBe(
      short.getBoundingClientRect().top
    );
  });

  it("leaves no decoration when the short cards pair up", async () => {
    const { container } = await renderGrid([
      wish("a", SHORT),
      wish("b", WIDE),
      wish("c", SHORT),
    ]);

    await expect.element(page.getByText(SHORT).first()).toBeVisible();
    expect(
      container.querySelector("li[aria-hidden=true]")
    ).not.toBeInTheDocument();
  });
});
