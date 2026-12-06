import type { AnyRoute } from "@tanstack/react-router";
import { Schema } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";

import { isAdminPage } from "#/modules/admin/admin-access.ts";
import { getRouter } from "#/router.tsx";

// The route tree imports the API's handler, which reads the server's env as it
// loads. These tests only read the routes, and never call the API.
vi.mock(import("@zenvie/server/handler"), () => ({
  handler: vi.fn<() => never>(),
}));

// The Open Graph tags read the request's origin, which a test without Start has
// none of.
vi.mock(import("@tanstack/react-start/server"), () => ({
  getRequest: () => new Request("https://zenvie.test/"),
}));

const router = getRouter();
const routes: readonly AnyRoute[] = Object.values(router.routesById);

/**
 * A route renders a page when it has a component and no child route; the
 * root renders the 404 page.
 */
const rendersPage = (route: AnyRoute) => {
  const children: unknown = route.children;

  return (
    route.isRoot ||
    (route.options.component !== undefined &&
      Object.keys(children ?? {}).length === 0)
  );
};

const Head = Schema.Struct({
  meta: Schema.optional(
    Schema.Array(
      Schema.UndefinedOr(
        Schema.Struct({ title: Schema.optional(Schema.String) })
      )
    )
  ),
});

/** What a `head` reads, before any data is loaded. */
const [rootMatch] = router.matchRoutes("/");

const noData = ({ forbidden }: { readonly forbidden: boolean }) => ({
  loaderData: undefined,
  match: { ...rootMatch, context: { forbidden } },
  matches: [],
  params: {},
});

/**
 * The title the `head` of `route` gives, before any data is loaded; for a
 * User who lacks the Permission of an Admin page when `forbidden`.
 */
const titleOf = async (
  route: AnyRoute,
  { forbidden = false }: { readonly forbidden?: boolean } = {}
): Promise<string | undefined> => {
  const result: unknown = await route.options.head?.(noData({ forbidden }));

  const { meta = [] } = Schema.decodeUnknownSync(Schema.UndefinedOr(Head))(
    result
  ) ?? { meta: [] };

  return meta.map((tag) => tag?.title).find((title) => title !== undefined);
};

describe("every route that renders a page", () => {
  it("titles the tab in its head", async () => {
    const pages = routes.filter((route) => rendersPage(route));

    const titles = await Promise.all(
      pages.map(async (route) => await titleOf(route))
    );

    const untitled = pages.flatMap((route, index) =>
      (titles[index] ?? "").trim() === "" ? [String(route.id)] : []
    );

    expect(untitled).toStrictEqual([]);
  });
});

describe("every Admin page", () => {
  // The Admin area renders the Forbidden page in place of the page, whose
  // `head` titles it (`adminPageTitle`).
  it("titles the Forbidden page it gives way to", async () => {
    const adminPages = routes.filter((route) => isAdminPage(String(route.id)));

    const titles = await Promise.all(
      adminPages.map(async (route) => ({
        id: String(route.id),
        title: await titleOf(route, { forbidden: true }),
      }))
    );

    expect(adminPages).not.toHaveLength(0);
    expect(titles).toStrictEqual(
      adminPages.map((route) => ({
        id: String(route.id),
        title: "You may not open this page | Zenvie",
      }))
    );
  });
});
