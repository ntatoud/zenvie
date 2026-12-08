import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import type { UserSearch } from "@zenvie/contracts/friends/user-search";

import { renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import type { ErrorBody, SentRequest } from "#/lib/test-utils.tsx";
import { ALICE } from "#/modules/friends/test-utils.tsx";
import { UserSearchPage } from "#/modules/friends/user-search-page.tsx";
import { UserSearchParams } from "#/modules/friends/user-search-params.ts";

type UserSearchJson = typeof UserSearch.Encoded;

const alice = {
  ...ALICE,
  isFriend: true,
  pictureUrl: "/pictures/0123abcd.webp",
};

const bruno = {
  displayName: "Bruno Alivier",
  handle: "bruno",
  id: "0196f0c4-0000-7000-8000-000000000b70",
  isFriend: false,
  pictureUrl: null,
};

const serve = (body: UserSearchJson | ErrorBody, status = 200) => {
  const reads: SentRequest[] = [];

  stubApi(() => ({ body, status }), { reads });

  return reads;
};

const SearchRoute = () => {
  const { q = "" } = Schema.decodeUnknownSync(UserSearchParams)(
    useRouterState({ select: (state) => state.location.search })
  );

  const navigate = useNavigate();

  return (
    <UserSearchPage
      onSearch={(query) => {
        void navigate({
          replace: true,
          search: query === "" ? {} : { q: query },
          to: ".",
        });
      }}
      query={q}
    />
  );
};

const renderPage = async (at = "/friends/search") =>
  await renderRoutes(
    {
      "/friends/$handle": () => <p>Friend page</p>,
      "/friends/search": SearchRoute,
    },
    { at }
  );

const searchBox = () => page.getByRole("searchbox", { name: "Name or handle" });

const type = async (text: string) => {
  await userEvent.type(searchBox(), text);
};

describe("the User search page", () => {
  it("asks for 3 characters before it searches", async () => {
    const reads = serve({ hasMore: false, users: [] });

    await renderPage();
    await type("al");

    await expect
      .element(
        page.getByText("Type at least 3 characters of a name or handle.")
      )
      .toBeVisible();
    expect(reads).toStrictEqual([]);
  });

  it("searches once the User pauses typing, without a submit, and lists each User with their Handle", async () => {
    const reads = serve({ hasMore: false, users: [alice, bruno] });

    await renderPage();
    await type("alice");

    await expect
      .element(page.getByRole("link", { name: /Alice/u }))
      .toHaveTextContent("Alice@alice");
    await expect.element(page.getByText("Bruno Alivier")).toBeVisible();
    await expect.element(page.getByText("@bruno")).toBeVisible();
    expect(
      reads
        .filter(({ path }) => path === "/api/user-search")
        .map(({ query }) => query)
    ).toStrictEqual([{ query: "alice" }]);
  });

  it("opens a Friend's Wishlists, and offers nothing for anyone else", async () => {
    serve({ hasMore: false, users: [alice, bruno] });

    await renderPage();
    await type("ali");

    await expect
      .element(page.getByRole("link", { name: /Alice/u }))
      .toHaveAttribute("href", "/friends/alice");
    expect(page.getByRole("link", { name: /Bruno/u }).query()).toBeNull();
  });

  it("shows each User's Profile picture, the generated one without", async () => {
    serve({ hasMore: false, users: [alice, bruno] });

    await renderPage();
    await type("ali");

    await expect.element(page.getByText("Bruno Alivier")).toBeVisible();
    expect(
      page
        .getByRole("link", { name: /Alice/u })
        .element()
        .querySelector('img[src^="/pictures/"]')
    ).toHaveAttribute("src", "/pictures/0123abcd.webp");
  });

  it("asks for a longer query when more Users match", async () => {
    serve({ hasMore: true, users: [alice] });

    await renderPage();
    await type("ali");

    await expect
      .element(
        page.getByText("More people match. Type more to narrow it down.")
      )
      .toBeVisible();
  });

  it("says when no one matches", async () => {
    serve({ hasMore: false, users: [] });

    await renderPage();
    await type("zzz");

    await expect.element(page.getByText("No one found")).toBeVisible();
    await expect
      .element(page.getByText("No name or handle starts with what you typed."))
      .toBeVisible();
  });

  it("stops the query at 50 characters", async () => {
    const reads = serve({ hasMore: false, users: [] });

    await renderPage();
    await type("a".repeat(60));

    await expect.element(searchBox()).toHaveValue("a".repeat(50));
    await expect.element(page.getByText("No one found")).toBeVisible();
    await expect
      .poll(() =>
        reads
          .filter(({ path }) => path === "/api/user-search")
          .map(({ query }) => query)
          .at(-1)
      )
      .toStrictEqual({ query: "a".repeat(50) });
  });

  it("keeps the query in the URL, without a history entry per search", async () => {
    serve({ hasMore: false, users: [alice] });

    const router = await renderPage();
    await type("ali");

    await expect
      .element(page.getByRole("link", { name: /Alice/u }))
      .toBeVisible();
    expect({ ...router.state.location.search }).toStrictEqual({ q: "ali" });
    expect(router.history).toHaveLength(1);
  });

  it("opens on the query of its URL", async () => {
    const reads = serve({ hasMore: false, users: [alice] });

    await renderPage("/friends/search?q=ali");

    await expect.element(searchBox()).toHaveValue("ali");
    await expect
      .element(page.getByRole("link", { name: /Alice/u }))
      .toBeVisible();
    expect(
      reads
        .filter(({ path }) => path === "/api/user-search")
        .map(({ query }) => query)
    ).toStrictEqual([{ query: "ali" }]);
  });

  it.each([
    ["trims", "%20%20ali%20%20", "ali"],
    ["cuts to 50 characters", "a".repeat(60), "a".repeat(50)],
  ])("%s the query in its URL", async (_, q, query) => {
    const reads = serve({ hasMore: false, users: [] });

    await renderPage(`/friends/search?q=${q}`);

    await expect.element(searchBox()).toHaveValue(query);
    await expect.element(page.getByText("No one found")).toBeVisible();
    expect(
      reads
        .filter(({ path }) => path === "/api/user-search")
        .map((read) => read.query)
    ).toStrictEqual([{ query }]);
  });

  it("reads a number or a boolean in its URL as the text it was", async () => {
    const reads = serve({ hasMore: false, users: [] });

    await renderPage("/friends/search?q=123");

    await expect.element(searchBox()).toHaveValue("123");
    await expect.element(page.getByText("No one found")).toBeVisible();
    expect(
      reads
        .filter(({ path }) => path === "/api/user-search")
        .map(({ query }) => query)
    ).toStrictEqual([{ query: "123" }]);
  });

  it.each([
    ["null", "null"],
    ["an array", "%5B1%5D"],
    ["an object", "%7B%22a%22%3A1%7D"],
  ])("reads %s in its URL as no query", async (_, q) => {
    const reads = serve({ hasMore: false, users: [] });

    await renderPage(`/friends/search?q=${q}`);

    await expect.element(searchBox()).toHaveValue("");
    await expect
      .element(
        page.getByText("Type at least 3 characters of a name or handle.")
      )
      .toBeVisible();
    expect(
      reads.filter(({ path }) => path === "/api/user-search")
    ).toStrictEqual([]);
  });

  it("offers to try again when the search fails", async () => {
    serve({ message: "boom" }, 500);

    await renderPage();
    await type("ali");

    await expect
      .element(page.getByText("Could not search. Try again."))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Try again" }))
      .toBeVisible();
  });
});
