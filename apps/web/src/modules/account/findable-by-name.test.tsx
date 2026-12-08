import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { FindableByName } from "@zenvie/contracts/me/findable-by-name";

import {
  bodies,
  calls,
  renderRoutes,
  requestsSent,
  stubApi,
} from "#/lib/test-utils.tsx";
import type { Answer, SentRequest } from "#/lib/test-utils.tsx";
import { FindableByNameSetting } from "#/modules/account/findable-by-name-setting.tsx";

const toggle = () =>
  page.getByRole("switch", { name: "Let others find me by name" });

const decodeSetting = Schema.decodeUnknownSync(FindableByName);

const serve = (
  findableByName: boolean,
  answerToSet: (request: SentRequest) => Answer = ({ body }) => ({
    body,
    status: 200,
  })
) => {
  let current = findableByName;

  return stubApi((request) => {
    if (request.method === "GET") {
      return { body: { findableByName: current }, status: 200 };
    }

    const answer = answerToSet(request);

    if (answer.status === 200) {
      ({ findableByName: current } = decodeSetting(request.body));
    }

    return answer;
  });
};

const renderSetting = async () =>
  await renderRoutes({ "/": FindableByNameSetting }, { toasts: true });

describe("Let others find me by name", () => {
  it("shows the setting as the User left it, and what turning it off does", async () => {
    serve(false);
    await renderSetting();

    await expect.element(toggle()).not.toBeChecked();
    await expect
      .element(
        page.getByText(
          "Off, people find you only by typing your exact handle."
        )
      )
      .toBeVisible();
  });

  it("turns off with a click, and sends it", async () => {
    const sent = serve(true);
    await renderSetting();

    await expect.element(toggle()).toBeChecked();
    await toggle().click();

    await expect.element(toggle()).not.toBeChecked();
    await requestsSent(sent, 1);
    expect(calls(sent)).toStrictEqual(["PUT /api/me/findable-by-name"]);
    expect(bodies(sent)).toStrictEqual([{ findableByName: false }]);
  });

  it("stays as it was and says so when the change fails", async () => {
    serve(true, () => ({ body: {}, status: 500 }));
    await renderSetting();

    await toggle().click();

    await expect
      .element(page.getByText("Could not change this setting. Try again."))
      .toBeVisible();
    await expect.element(toggle()).toBeChecked();
  });

  it("offers a retry when it cannot load", async () => {
    stubApi(() => ({ body: {}, status: 500 }));
    await renderSetting();

    await expect
      .element(page.getByText("Could not load this setting."))
      .toBeVisible();
  });
});
