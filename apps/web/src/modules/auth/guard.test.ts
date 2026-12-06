import { isRedirect } from "@tanstack/react-router";
import type { redirect } from "@tanstack/react-router";
import { describe, expect, it } from "vite-plus/test";

import { assertSignedIn, refuseSignedIn } from "#/modules/auth/guard.ts";

const ada = {
  displayName: "Ada",
  email: "ada@example.com",
  handle: "ada",
  id: "0196f0c4-0000-7000-8000-000000000001",
  pictureHash: null,
  role: null,
};

const redirectOf = (
  guard: () => void
): ReturnType<typeof redirect> | undefined => {
  try {
    guard();
  } catch (error) {
    if (isRedirect(error)) {
      return error;
    }

    throw error;
  }

  return undefined;
};

describe("an _authenticated route", () => {
  it("lets a signed-in User through", () => {
    expect(
      redirectOf(() => {
        assertSignedIn(ada, "/lists/42?tab=items");
      })
    ).toBeUndefined();
  });

  it("sends a visitor to /sign-in, back to the page they opened", () => {
    const sent = redirectOf(() => {
      assertSignedIn(null, "/lists/42?tab=items");
    });

    expect(sent?.options).toMatchObject({
      search: { redirect: "/lists/42?tab=items" },
      to: "/sign-in",
    });
  });
});

describe("a _public route", () => {
  it("lets a visitor through", () => {
    expect(
      redirectOf(() => {
        refuseSignedIn(null);
      })
    ).toBeUndefined();
  });

  it("sends a signed-in User to /", () => {
    const sent = redirectOf(() => {
      refuseSignedIn(ada);
    });

    expect(sent?.options).toMatchObject({ to: "/" });
  });
});
