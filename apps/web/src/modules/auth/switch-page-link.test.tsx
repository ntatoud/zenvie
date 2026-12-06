import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { RedirectSearch, stripRedirectHome } from "#/modules/auth/redirect.ts";
import { SwitchPageLink } from "#/modules/auth/switch-page-link.tsx";

const renderSignIn = async (redirect: string) => {
  const rootRoute = createRootRoute();

  const search = {
    search: { middlewares: [stripRedirectHome] },
    validateSearch: Schema.toStandardSchemaV1(RedirectSearch),
  };

  const signIn = createRoute({
    ...search,
    component: () => (
      <SwitchPageLink
        prompt="No account yet?"
        redirect={redirect}
        to="/sign-up"
      >
        Sign up
      </SwitchPageLink>
    ),
    getParentRoute: () => rootRoute,
    path: "/sign-in",
  });

  const signUp = createRoute({
    ...search,
    getParentRoute: () => rootRoute,
    path: "/sign-up",
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/sign-in"] }),
    routeTree: rootRoute.addChildren([signIn, signUp]),
  });

  await render(<RouterProvider router={router} />);
};

describe("the link between Sign-in and Sign-up", () => {
  it("keeps where to land once signed in", async () => {
    await renderSignIn("/invite/abc");

    await expect
      .element(page.getByRole("link", { name: "Sign up" }))
      .toHaveAttribute("href", "/sign-up?redirect=%2Finvite%2Fabc");
  });
});
