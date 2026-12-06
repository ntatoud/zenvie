import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { renderRoutes } from "#/lib/test-utils.tsx";
import { DataExportSetting } from "#/modules/account/data-export-setting.tsx";
import {
  ADA_EXPORT,
  catchDownloads,
  serve,
} from "#/modules/account/testing/password-requests.ts";

vi.setConfig({ testTimeout: 15_000 });

const renderSetting = async () =>
  await renderRoutes({ "/": DataExportSetting });

const dialog = () => page.getByRole("dialog");

const password = () => dialog().getByLabelText("Your password, to confirm");

const confirm = () =>
  dialog().getByRole("button", { name: "Download my data" });

const open = async () => {
  await page.getByRole("button", { name: "Download" }).click();
};

describe("downloading one's data", () => {
  it("asks for the password, says what the file holds, and sends nothing without one", async () => {
    const sent = serve();
    await renderSetting();

    await open();

    await expect
      .element(dialog().getByRole("heading"))
      .toHaveTextContent("Download your data?");
    await expect
      .element(
        dialog().getByText(
          "A JSON file of your details, sign-ins, Wishlists, Circles, Friends, Reservations, Secret Wishes and Profile picture, which you or another app can read. It never holds your password."
        )
      )
      .toBeVisible();

    await confirm().click();

    await expect
      .element(dialog().getByText("Enter your password."))
      .toBeVisible();
    expect(sent).toStrictEqual([]);
  });

  it("shows a wrong password on its field, then downloads the file and closes", async () => {
    const downloads = catchDownloads();

    const sent = serve(
      { body: { _tag: "WrongPassword" }, status: 403 },
      { body: ADA_EXPORT, status: 200 }
    );

    await renderSetting();

    await open();
    await password().fill("not mine");
    await confirm().click();

    await expect
      .element(dialog().getByText("This is not your password."))
      .toBeVisible();
    expect(downloads).toStrictEqual([]);

    await password().fill("correct horse battery");
    await confirm().click();

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(sent).toStrictEqual([
      {
        body: { password: "not mine" },
        method: "POST",
        path: "/api/me/export",
      },
      {
        body: { password: "correct horse battery" },
        method: "POST",
        path: "/api/me/export",
      },
    ]);
    expect(downloads.map(({ fileName }) => fileName)).toStrictEqual([
      "zenvie-export-ada-2026-12-03.json",
    ]);

    const [download] = downloads;

    expect(download?.file.type).toBe("application/json");
    expect(JSON.parse((await download?.file.text()) ?? "")).toStrictEqual(
      ADA_EXPORT
    );
  });

  it("stays open with a message when the export fails", async () => {
    const downloads = catchDownloads();
    serve({ status: 500 });
    await renderSetting();

    await open();
    await password().fill("correct horse battery");
    await confirm().click();

    await expect
      .element(
        dialog().getByText("Could not export your data. Try again.").first()
      )
      .toBeVisible();
    expect(downloads).toStrictEqual([]);
  });
});
