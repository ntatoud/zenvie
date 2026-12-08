import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { FindableByName } from "@zenvie/contracts/me/findable-by-name";

import { bodies, calls, requestsSent, stubApi } from "#/lib/test-utils.tsx";
import {
  ada,
  renderAccountPage,
} from "#/modules/account/testing/render-account-page.tsx";

const toggle = () =>
  page.getByRole("switch", { name: "Let others find me by name" });

const decodeSetting = Schema.decodeUnknownSync(FindableByName);

const serve = (status = 200) =>
  stubApi(({ body }) =>
    status === 200
      ? { body: { ...ada, ...decodeSetting(body) }, status }
      : { body: {}, status }
  );

describe("Let others find me by name", () => {
  it("shows the setting as the User left it, and what turning it off does", async () => {
    await renderAccountPage({ ...ada, findableByName: false });

    await expect.element(toggle()).not.toBeChecked();
    await expect
      .element(
        page.getByText("Off, people find you only by typing your exact handle.")
      )
      .toBeVisible();
  });

  it("turns off with a click, sends it, and keeps the User it answers", async () => {
    const sent = serve();
    await renderAccountPage();

    await expect.element(toggle()).toBeChecked();
    await toggle().click();

    await requestsSent(sent, 1);
    expect(calls(sent)).toStrictEqual(["PUT /api/me/findable-by-name"]);
    expect(bodies(sent)).toStrictEqual([{ findableByName: false }]);
    await expect.element(toggle()).not.toBeChecked();
    await expect.element(toggle()).toBeEnabled();
  });

  it("stays as it was and says so when the change fails", async () => {
    serve(500);
    await renderAccountPage();

    await toggle().click();

    await expect
      .element(page.getByText("Could not change this setting. Try again."))
      .toBeVisible();
    await expect.element(toggle()).toBeChecked();
  });
});
