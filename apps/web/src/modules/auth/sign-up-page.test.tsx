import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { Schema } from "effect";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { bodies, stubApi } from "#/lib/test-utils.tsx";
import { stripRedirectHome } from "#/modules/auth/redirect.ts";
import { SignUpPage } from "#/modules/auth/sign-up-page.tsx";
import { SignUpSearch } from "#/modules/auth/sign-up-search.ts";

vi.setConfig({ testTimeout: 15_000 });

type Answer = "created" | "emailAlreadyUsed" | "handleAlreadyUsed";

const answers = {
  created: {
    body: {
      displayName: "Ada",
      email: "ada@example.com",
      handle: "ada",
      id: "user-1",
    },
    status: 201,
  },
  emailAlreadyUsed: { body: { _tag: "EmailAlreadyUsed" }, status: 409 },
  handleAlreadyUsed: { body: { _tag: "HandleAlreadyUsed" }, status: 409 },
} satisfies Record<Answer, { body: unknown; status: number }>;

/** `/sign-up` as the app declares it, and `/home` and `/welcome` to land on. */
const renderSignUp = async ({
  answer = "created",
  landing,
  url = "/sign-up?redirect=%2Fhome",
}: {
  readonly answer?: Answer;
  readonly landing?: string;
  readonly url?: string;
} = {}) => {
  const sent = stubApi(() => answers[answer]);
  const rootRoute = createRootRoute();

  const signUp = createRoute({
    // Room above, as PublicLayout's header gives: Back and Dev sign-in float over the title.
    component: () => (
      <div className="pt-16">
        <SignUpPage {...signUp.useSearch()} landing={landing} />
      </div>
    ),
    getParentRoute: () => rootRoute,
    path: "/sign-up",
    search: { middlewares: [stripRedirectHome] },
    validateSearch: Schema.toStandardSchemaV1(SignUpSearch),
  });

  const home = createRoute({
    component: () => <p>Home</p>,
    getParentRoute: () => rootRoute,
    path: "/home",
  });

  const welcome = createRoute({
    component: () => <p>Tour</p>,
    getParentRoute: () => rootRoute,
    path: "/welcome",
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [url] }),
    routeTree: rootRoute.addChildren([signUp, home, welcome]),
  });

  // Strict, as the app runs in development: it unmounts and mounts again.
  await render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>
  );

  return { router, sent };
};

const fillStepOne = async () => {
  await page.getByLabelText("Email").fill("ada@example.com");
  await page.getByLabelText("Password").fill("correct horse battery");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect.element(page.getByLabelText("Handle")).toBeVisible();
};

const fillStepTwo = async () => {
  await page.getByLabelText("Display name").fill("Ada");
  await page.getByLabelText("Handle").fill("ada");
  await page.getByRole("button", { name: "Sign up" }).click();
};

describe("Sign-up, step 1", () => {
  it("asks for the email and password, next to Sign in and Dev sign-in", async () => {
    await renderSignUp();

    await expect
      .element(page.getByRole("heading", { name: "Sign up" }))
      .toBeVisible();
    await expect.element(page.getByLabelText("Email")).toBeVisible();
    await expect.element(page.getByLabelText("Password")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Sign in" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Dev sign-in" }))
      .toBeVisible();
    await expect.element(page.getByLabelText("Display name")).not.toBeVisible();
    await expect.element(page.getByLabelText("Handle")).not.toBeVisible();
  });

  it("stays on step 1 while a value is invalid", async () => {
    const { router, sent } = await renderSignUp();

    await page.getByLabelText("Email").fill("ada@example.com");
    await page.getByLabelText("Password").fill("short");
    await page.getByRole("button", { name: "Continue" }).click();

    await expect
      .element(page.getByText("Password must be at least 12 characters."))
      .toBeVisible();
    expect({ ...router.state.location.search }).toStrictEqual({
      redirect: "/home",
    });
    expect(sent).toHaveLength(0);
  });

  it("moves on to step 2 without asking the server, the password kept out of the URL", async () => {
    const { router, sent } = await renderSignUp();

    await fillStepOne();

    await expect
      .element(page.getByRole("heading", { name: "Tell us about you" }))
      .toBeVisible();
    await expect.element(page.getByLabelText("Display name")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "the privacy policy" }))
      .toBeVisible();
    await expect.element(page.getByLabelText("Email")).not.toBeVisible();
    expect(
      page.getByRole("button", { name: "Dev sign-in" }).elements()
    ).toHaveLength(0);
    expect({ ...router.state.location.search }).toStrictEqual({
      redirect: "/home",
      step: 2,
    });
    expect(router.state.location.href).not.toContain("horse");
    expect(sent).toHaveLength(0);
  });

  it("asks for no consent on either step: there is no checkbox", async () => {
    await renderSignUp();

    expect(page.getByRole("checkbox").elements()).toHaveLength(0);
    await fillStepOne();
    expect(page.getByRole("checkbox").elements()).toHaveLength(0);
  });
});

describe("Sign-up, between its steps", () => {
  it("goes back to step 1 with its values kept on browser Back", async () => {
    const { router } = await renderSignUp();

    await fillStepOne();
    router.history.back();

    await expect
      .element(page.getByLabelText("Email"))
      .toHaveValue("ada@example.com");
    await expect
      .element(page.getByLabelText("Password"))
      .toHaveValue("correct horse battery");
  });

  it("goes back to step 1 with its own Back button", async () => {
    await renderSignUp();

    await fillStepOne();
    await page.getByRole("link", { name: "Back" }).click();

    await expect
      .element(page.getByLabelText("Email"))
      .toHaveValue("ada@example.com");
  });

  it("shows step 1 when step 2 is opened without step 1's values", async () => {
    const { router } = await renderSignUp({
      url: "/sign-up?redirect=%2Fhome&step=2",
    });

    await expect.element(page.getByLabelText("Email")).toBeVisible();
    await expect.element(page.getByLabelText("Handle")).not.toBeVisible();
    await vi.waitFor(() => {
      expect({ ...router.state.location.search }).toStrictEqual({
        redirect: "/home",
      });
    });
  });
});

describe("Sign-up, the suggested Handle", () => {
  it("fills the Handle from the display name as it is typed", async () => {
    await renderSignUp();

    await fillStepOne();
    await page.getByLabelText("Display name").fill("Élodie Martin");

    await expect
      .element(page.getByLabelText("Handle"))
      .toHaveValue("elodie_martin");

    await page.getByLabelText("Display name").fill("42 Jo");

    await expect.element(page.getByLabelText("Handle")).toHaveValue("");
  });

  it("leaves a Handle edited by hand alone when the display name changes", async () => {
    await renderSignUp();

    await fillStepOne();
    await page.getByLabelText("Display name").fill("Élodie");
    await page.getByLabelText("Handle").fill("lodie");
    await page.getByLabelText("Display name").fill("Élodie Martin");

    await expect.element(page.getByLabelText("Handle")).toHaveValue("lodie");
  });

  it("sends the suggestion when it is kept", async () => {
    const { sent } = await renderSignUp();

    await fillStepOne();
    await page.getByLabelText("Display name").fill("Ada Lovelace");
    await page.getByRole("button", { name: "Sign up" }).click();

    await expect.element(page.getByText("Home")).toBeVisible();
    expect(bodies(sent)).toStrictEqual([
      {
        displayName: "Ada Lovelace",
        email: "ada@example.com",
        handle: "ada_lovelace",
        password: "correct horse battery",
      },
    ]);
  });
});

describe("Sign-up, its request", () => {
  it("sends the four values once, then lands on redirect", async () => {
    const { router, sent } = await renderSignUp();

    await fillStepOne();
    await fillStepTwo();

    await expect.element(page.getByText("Home")).toBeVisible();
    expect(router.state.location.pathname).toBe("/home");
    expect(bodies(sent)).toStrictEqual([
      {
        displayName: "Ada",
        email: "ada@example.com",
        handle: "ada",
        password: "correct horse battery",
      },
    ]);
  });

  it("lands on landing instead, when given one", async () => {
    const { router } = await renderSignUp({
      landing: "/welcome?redirect=%2Fhome",
    });

    await fillStepOne();
    await fillStepTwo();

    await expect.element(page.getByText("Tour")).toBeVisible();
    expect(router.state.location.href).toBe("/welcome?redirect=%2Fhome");
  });

  it("brings back step 1 with the error on the email when it is already used", async () => {
    const { router } = await renderSignUp({ answer: "emailAlreadyUsed" });

    await fillStepOne();
    await fillStepTwo();

    await expect
      .element(page.getByText("This email is already used. Sign in instead."))
      .toBeVisible();
    await expect
      .element(page.getByLabelText("Email"))
      .toHaveAttribute("aria-invalid", "true");
    expect({ ...router.state.location.search }).toStrictEqual({
      redirect: "/home",
    });
  });

  it("stays on step 2 with the error on the Handle when it is already used", async () => {
    const { router } = await renderSignUp({ answer: "handleAlreadyUsed" });

    await fillStepOne();
    await fillStepTwo();

    await expect
      .element(page.getByText("This handle is taken. Pick another one."))
      .toBeVisible();
    await expect
      .element(page.getByLabelText("Handle"))
      .toHaveAttribute("aria-invalid", "true");
    expect({ ...router.state.location.search }).toStrictEqual({
      redirect: "/home",
      step: 2,
    });
  });
});
