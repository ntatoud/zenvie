import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { RedirectSearch, stripRedirectHome } from "#/modules/auth/redirect.ts";

const decode = Schema.decodeUnknownSync(RedirectSearch);

describe("the search params of /sign-in", () => {
  it("keep a redirect to a path of the app, with its search and hash", () => {
    expect(decode({ redirect: "/lists/42?tab=items#top" })).toStrictEqual({
      redirect: "/lists/42?tab=items#top",
    });
  });

  it("redirect to / without a redirect", () => {
    expect(decode({})).toStrictEqual({ redirect: "/" });
  });

  it.each([
    ["an absolute URL", "https://evil.example/steal"],
    ["a protocol-relative URL", "//evil.example/steal"],
    ["a backslash that browsers read as a slash", "/\\evil.example"],
    ["a path that normalizes to //host", "/.//evil.example"],
    ["an encoded dot that normalizes to //host", "/%2e//evil.example"],
    ["a relative path", "lists/42"],
    ["an empty string", ""],
    // The router parses `?redirect=42` as a number.
    ["a number", 42],
  ])("redirect to / instead of %s", (_case, redirect) => {
    expect(decode({ redirect })).toStrictEqual({ redirect: "/" });
  });
});

const signInHref = (redirect: string): string => {
  const rootRoute = createRootRoute();

  const signIn = createRoute({
    getParentRoute: () => rootRoute,
    path: "/sign-in",
    search: { middlewares: [stripRedirectHome] },
    validateSearch: Schema.toStandardSchemaV1(RedirectSearch),
  });

  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: rootRoute.addChildren([signIn]),
  });

  return router.buildLocation({ search: { redirect }, to: "/sign-in" }).href;
};

describe("a link to /sign-in", () => {
  it("leaves out a redirect to /", () => {
    expect(signInHref("/")).toBe("/sign-in");
  });

  it("keeps a redirect to another path", () => {
    expect(signInHref("/lists/42")).toBe("/sign-in?redirect=%2Flists%2F42");
  });
});
