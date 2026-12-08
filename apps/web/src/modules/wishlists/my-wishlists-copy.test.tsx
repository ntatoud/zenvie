import { QueryClient } from "@tanstack/react-query";
import { Deferred, Effect } from "effect";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { cleanup } from "vitest-browser-react";

import {
  closeLocalCopy,
  COPY_SCHEMA_VERSION,
  eraseLocalCopy,
  followSession,
  openLocalCopy,
} from "#/lib/local-database.ts";
import { newDevice, renderRoutes, stubApi } from "#/lib/test-utils.tsx";
import { DeleteMeSetting } from "#/modules/account/delete-me-setting.tsx";
import { useSwitchUser } from "#/modules/auth/current-user.ts";
import { useLeaveEndedSession } from "#/modules/auth/signed-in-area.tsx";
import { MyWishlistsPage } from "#/modules/wishlists/my-wishlists-page.tsx";
import { birthday } from "#/modules/wishlists/test-utils.ts";
import { wishlistsCollection } from "#/modules/wishlists/wishlists-collection.ts";

const ADA = "0196f0c4-0000-7000-8000-0000000000a1";
const BOB = "0196f0c4-0000-7000-8000-0000000000b2";

const DAY_MS = 86_400_000;

const ANSWERS = {
  answers: { body: [birthday], status: 200 },
  down: { status: 503 },
  "signed out": { body: { _tag: "SignedOut" }, status: 401 },
  slow: { status: 503 },
} as const;

interface ApiState {
  mode: "answers" | "down" | "signed out" | "slow";
}

const stubWishlists = () => {
  const state: ApiState = { mode: "answers" };
  const never = Effect.runSync(Deferred.make<undefined>());

  onTestFinished(() => {
    Effect.runSync(Deferred.succeed(never, undefined));
  });
  stubApi(async ({ method }) => {
    if (method === "POST") {
      return { status: 204 };
    }

    if (state.mode === "slow") {
      await Effect.runPromise(Deferred.await(never));
    }

    return ANSWERS[state.mode];
  });

  return state;
};

const SignedInPage = () => {
  useLeaveEndedSession();

  const switchUser = useSwitchUser();

  return (
    <>
      <MyWishlistsPage />
      <button
        onClick={() => {
          switchUser("/sign-in").catch(reportError);
        }}
        type="button"
      >
        Sign out
      </button>
      <DeleteMeSetting handle="ada" />
    </>
  );
};

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });

const openTabs: QueryClient[] = [];

const closeTabs = async () => {
  await cleanup();
  await Promise.all(openTabs.splice(0).map(closeLocalCopy));
};

const openMyWishlists = async (
  device: string,
  {
    owner = ADA,
    schemaVersion = COPY_SCHEMA_VERSION,
  }: { readonly owner?: string; readonly schemaVersion?: number } = {}
) => {
  const client = newClient();
  openTabs.push(client);
  onTestFinished(closeTabs);

  await openLocalCopy(client, owner, { name: device, schemaVersion });

  return await renderRoutes(
    { "/": SignedInPage, "/sign-in": () => <p>Sign-in page</p> },
    { client }
  );
};

const reload = async (
  device: string,
  options?: Parameters<typeof openMyWishlists>[1]
) => {
  await closeTabs();
  await openMyWishlists(device, options);
};

const birthdayLink = () => page.getByRole("link", { name: /Birthday/u });

const loadFailed = () => page.getByText("Could not load your Wishlists.");

const seen = async (device: string, api: ApiState) => {
  await openMyWishlists(device);
  await expect.element(birthdayLink()).toBeVisible();
  api.mode = "down";
};

describe("My Wishlists, kept on the device", () => {
  it("shows the last Wishlists at once when opened again, before the API answers", async () => {
    const api = stubWishlists();
    const device = newDevice();

    await seen(device, api);
    api.mode = "slow";
    await reload(device);

    await expect.element(birthdayLink()).toBeVisible();
  });

  it("keeps nothing after a Sign-out", async () => {
    const api = stubWishlists();
    const device = newDevice();

    await seen(device, api);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect.element(page.getByText("Sign-in page")).toBeVisible();
    await reload(device);

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("never shows the previous User's Wishlists to another User", async () => {
    const api = stubWishlists();
    const device = newDevice();

    await seen(device, api);
    await reload(device, { owner: BOB });
    expect(birthdayLink().query()).toBeNull();

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("erases the previous User's copy once another User opens theirs", async () => {
    const api = stubWishlists();
    const device = newDevice();

    await seen(device, api);
    await reload(device, { owner: BOB });
    await expect.element(loadFailed()).toBeVisible();
    await reload(device);

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("erases the copy and goes to Sign-in on the first 401", async () => {
    const api = stubWishlists();
    const device = newDevice();

    await seen(device, api);
    api.mode = "signed out";
    await reload(device);
    await expect.element(page.getByText("Sign-in page")).toBeVisible();
    api.mode = "down";
    await reload(device);

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("keeps nothing once the User deleted themselves", async () => {
    const api = stubWishlists();
    const device = newDevice();

    await seen(device, api);
    await page.getByRole("button", { name: "Delete" }).click();
    await page
      .getByRole("dialog")
      .getByLabelText("Your password, to confirm")
      .fill("correct horse battery");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete my account" })
      .click();
    await expect.element(page.getByText("Sign-in page")).toBeVisible();
    await reload(device);

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("keeps a copy synced 6 days ago, and discards one synced over 7 days ago", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const api = stubWishlists();
    const device = newDevice();
    const syncedAt = Date.now();

    await seen(device, api);
    vi.setSystemTime(syncedAt + 6 * DAY_MS);
    await reload(device);
    await expect.element(birthdayLink()).toBeVisible();
    vi.setSystemTime(syncedAt + 8 * DAY_MS);
    await reload(device);

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("discards a copy saved under another schema version", async () => {
    const api = stubWishlists();
    const device = newDevice();

    await seen(device, api);
    await reload(device, { schemaVersion: COPY_SCHEMA_VERSION + 1 });

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("keeps nothing for a page opened without a copy, as a visitor's", async () => {
    const api = stubWishlists();

    await renderRoutes({ "/": MyWishlistsPage });
    await expect.element(birthdayLink()).toBeVisible();
    api.mode = "down";
    await cleanup();
    await renderRoutes({ "/": MyWishlistsPage });

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("works online when the browser refuses to keep a copy, and keeps nothing", async () => {
    const api = stubWishlists();
    const refused = "no/opfs";

    await seen(refused, api);
    await reload(refused);

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("signs out every other tab when one signs out", async () => {
    stubWishlists();
    const device = newDevice();

    await openMyWishlists(device);
    await openMyWishlists(device);
    await expect.element(birthdayLink().nth(1)).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).first().click();

    await expect.element(page.getByText("Sign-in page").nth(1)).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("erases the copy when a load finds the Session ended", async () => {
    const api = stubWishlists();
    const device = newDevice();

    await seen(device, api);
    await closeTabs();
    await followSession(newClient(), null, { name: device });
    await reload(device);

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });

  it("signs out the other tabs when a tab without a copy signs in", async () => {
    stubWishlists();
    const device = newDevice();

    await openMyWishlists(device);
    await expect.element(birthdayLink()).toBeVisible();
    await eraseLocalCopy(newClient(), { name: device });

    await expect.element(page.getByText("Sign-in page")).toBeVisible();
  });

  it("keeps the copy of the User whose tab holds it when another User's tab erases", async () => {
    const api = stubWishlists();
    const device = newDevice();
    const otherTab = newClient();

    await seen(device, api);
    await openLocalCopy(otherTab, BOB, { name: device });
    await eraseLocalCopy(otherTab);
    await reload(device);

    await expect.element(birthdayLink()).toBeVisible();
  });

  it("never labels the copy again once a Sign-in elsewhere erased it", async () => {
    const api = stubWishlists();
    const device = newDevice();
    const olderTab = newClient();

    await openLocalCopy(olderTab, ADA, { name: device });
    await wishlistsCollection(olderTab).preload();
    await eraseLocalCopy(newClient(), { name: device });
    await olderTab.refetchQueries();
    await closeLocalCopy(olderTab);
    api.mode = "down";
    await openMyWishlists(device);

    await expect.element(loadFailed()).toBeVisible();
    expect(birthdayLink().query()).toBeNull();
  });
});
