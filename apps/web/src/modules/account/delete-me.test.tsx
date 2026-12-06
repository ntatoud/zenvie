import { Deferred, Effect } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { renderRoutes } from "#/lib/test-utils.tsx";
import { DeleteMeSetting } from "#/modules/account/delete-me-setting.tsx";
import {
  ADA_EXPORT,
  catchDownloads,
  serve,
} from "#/modules/account/testing/password-requests.ts";

vi.setConfig({ testTimeout: 15_000 });

/** The setting at `/`, and the Sign-in page at `/sign-in`. */
const renderSetting = async () =>
  await renderRoutes(
    {
      "/": () => <DeleteMeSetting handle="ada" />,
      "/sign-in": () => <p>Sign-in page</p>,
    },
    { toasts: true }
  );

const dialog = () => page.getByRole("dialog");

const password = () => dialog().getByLabelText("Your password, to confirm");

const confirm = () =>
  dialog().getByRole("button", { name: "Delete my account" });

const download = () =>
  dialog().getByRole("button", { name: "Download my data" });

const open = async () => {
  await page.getByRole("button", { name: "Delete" }).click();
};

describe("deleting oneself, the dialog", () => {
  it("says what will be lost, and how long backups keep the data, before asking for the password, and sends nothing without one", async () => {
    const sent = serve();
    await renderSetting();

    await open();

    await expect
      .element(dialog().getByRole("heading"))
      .toHaveTextContent("Delete your account?");
    await expect
      .element(
        dialog().getByText(
          "Your Wishlists and their Wishes are deleted, with every Reservation on them."
        )
      )
      .toBeVisible();
    await expect
      .element(
        dialog().getByText(
          "Your Friendships end, and your Reservations on your Friends' Wishlists are cancelled."
        )
      )
      .toBeVisible();
    await expect
      .element(dialog().getByText("Your Handle @ada becomes free for anyone."))
      .toBeVisible();
    await expect.element(password()).toBeVisible();

    await expect
      .element(
        dialog().getByText(
          /^Your data is erased right away\. Our backups keep it for 6 hours at most, then it is gone from them too\./u
        )
      )
      .toBeVisible();
    await expect
      .element(dialog().getByRole("link", { name: "Learn more about backups" }))
      .toHaveAttribute(
        "href",
        "https://neon.com/docs/postgres/backup-restore/history-window"
      );

    await confirm().click();

    await expect
      .element(dialog().getByText("Enter your password."))
      .toBeVisible();
    expect(sent).toStrictEqual([]);
  });
});

describe("deleting oneself, the password", () => {
  it("shows a wrong password on its field, then deletes and lands signed out", async () => {
    const sent = serve(
      { body: { _tag: "WrongPassword" }, status: 403 },
      { status: 204 }
    );

    const router = await renderSetting();

    await open();
    await password().fill("not mine");
    await confirm().click();

    await expect
      .element(dialog().getByText("This is not your password."))
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/");

    await password().fill("correct horse battery");
    await confirm().click();

    await expect.element(page.getByText("Sign-in page")).toBeVisible();
    await expect
      .element(page.getByText("Your account is deleted."))
      .toBeVisible();
    expect(sent).toStrictEqual([
      {
        body: { password: "not mine" },
        method: "POST",
        path: "/api/me/delete",
      },
      {
        body: { password: "correct horse battery" },
        method: "POST",
        path: "/api/me/delete",
      },
    ]);
  });

  it("stays open with a message when the deletion fails", async () => {
    serve({ status: 500 });
    const router = await renderSetting();

    await open();
    await password().fill("correct horse battery");
    await confirm().click();

    // The visible error, ahead of the form's screen-reader <output>, which says it a frame later.
    await expect
      .element(
        dialog().getByText("Could not delete your account. Try again.").first()
      )
      .toBeVisible();
    expect(router.state.location.pathname).toBe("/");
  });
});

describe("deleting oneself, downloading one's data first", () => {
  it("offers the download once a password is typed, downloads with it, and keeps the dialog open with nothing deleted", async () => {
    const downloads = catchDownloads();
    const sent = serve({ body: ADA_EXPORT, status: 200 });
    const router = await renderSetting();

    await open();
    await expect.element(download()).toBeDisabled();
    await password().fill("correct horse battery");
    await expect.element(download()).toBeEnabled();
    await download().click();

    await expect
      .poll(() => downloads.map(({ fileName }) => fileName))
      .toStrictEqual(["zenvie-export-ada-2026-12-03.json"]);
    await expect.element(dialog()).toBeVisible();
    await expect.element(password()).toHaveValue("correct horse battery");
    expect(router.state.location.pathname).toBe("/");
    expect(sent).toStrictEqual([
      {
        body: { password: "correct horse battery" },
        method: "POST",
        path: "/api/me/export",
      },
    ]);
  });

  it("shows a wrong password on its field, as deleting would, and downloads nothing", async () => {
    const downloads = catchDownloads();
    const sent = serve({ body: { _tag: "WrongPassword" }, status: 403 });
    const router = await renderSetting();

    await open();
    await password().fill("not mine");
    await download().click();

    await expect
      .element(dialog().getByText("This is not your password."))
      .toBeVisible();
    await expect.element(password()).toHaveAttribute("aria-invalid", "true");
    expect(downloads).toStrictEqual([]);
    expect(router.state.location.pathname).toBe("/");
    expect(sent).toStrictEqual([
      {
        body: { password: "not mine" },
        method: "POST",
        path: "/api/me/export",
      },
    ]);
  });

  it("says why when the export fails, and deletes nothing", async () => {
    const downloads = catchDownloads();
    const sent = serve({ status: 500 });
    await renderSetting();

    await open();
    await password().fill("correct horse battery");
    await download().click();

    await expect
      .element(page.getByText("Could not export your data. Try again."))
      .toBeVisible();
    await expect.element(dialog()).toBeVisible();
    expect(downloads).toStrictEqual([]);
    expect(sent.map(({ path }) => path)).toStrictEqual(["/api/me/export"]);
  });

  it("deletes only once a download under way is saved", async () => {
    const exported = Effect.runSync(Deferred.make<undefined>());
    const downloads = catchDownloads();

    const sent = serve(
      {
        after: Effect.runPromise(Deferred.await(exported)),
        body: ADA_EXPORT,
        status: 200,
      },
      { status: 204 }
    );

    await renderSetting();

    await open();
    await password().fill("correct horse battery");
    await download().click();
    await confirm().click();

    await expect.element(confirm()).toHaveAttribute("aria-disabled", "true");
    expect(sent.map(({ path }) => path)).toStrictEqual(["/api/me/export"]);

    Effect.runSync(Deferred.succeed(exported, undefined));

    await expect.element(page.getByText("Sign-in page")).toBeVisible();
    expect(downloads.map(({ fileName }) => fileName)).toStrictEqual([
      "zenvie-export-ada-2026-12-03.json",
    ]);
    expect(sent.map(({ path }) => path)).toStrictEqual([
      "/api/me/export",
      "/api/me/delete",
    ]);
  });

  it("drops a refusal that answers after the dialog closed", async () => {
    const refused = Effect.runSync(Deferred.make<undefined>());

    serve({
      after: Effect.runPromise(Deferred.await(refused)),
      body: { _tag: "WrongPassword" },
      status: 403,
    });
    await renderSetting();

    await open();
    await password().fill("not mine");
    await download().click();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();
    await open();

    Effect.runSync(Deferred.succeed(refused, undefined));

    // Time for the refusal to land; a field shows its error once left.
    await Effect.runPromise(Effect.sleep("300 millis"));
    await password().click();
    await userEvent.keyboard("{Tab}");

    await expect.element(password()).toHaveValue("");
    await expect
      .element(password())
      .not.toHaveAttribute("aria-invalid", "true");
    await expect
      .element(dialog().getByText("This is not your password."))
      .not.toBeInTheDocument();
  });
});
