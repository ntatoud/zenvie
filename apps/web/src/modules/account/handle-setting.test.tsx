import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { bodies, stubApi } from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import {
  ada,
  renderAccountPage,
} from "#/modules/account/testing/render-account-page.tsx";

const decodeChange = Schema.decodeUnknownSync(
  Schema.Struct({ handle: Schema.String })
);

/**
 * Answers the Handle endpoint as the server would, with `answer` for a
 * refusal. Returns the requests the page sent to it.
 */
const serveHandle = (answer?: Answer) =>
  stubApi(
    ({ body }) =>
      answer ?? {
        body: { ...ada, handle: decodeChange(body).handle },
        status: 200,
      }
  );

const openHandleForm = async () => {
  await page.getByRole("button", { name: "Edit your Handle" }).click();

  return page.getByRole("textbox", { name: "Handle" });
};

/** Opens the Handle's form, fills it with `handle` and submits. */
const changeHandle = async (handle: string) => {
  const field = await openHandleForm();
  await field.fill(handle);
  await page.getByRole("button", { name: "Change Handle" }).click();

  return field;
};

describe("the Account page, its Handle", () => {
  it("warns that the old Handle is freed, then saves the new one, lowercased, and shows it", async () => {
    const sent = serveHandle();
    await renderAccountPage();

    const field = await openHandleForm();
    await expect
      .element(
        page.getByText(
          "Your old @ada becomes free for anyone at once, and links to it stop working."
        )
      )
      .toBeVisible();
    await expect.element(field).toHaveValue("ada");
    await field.fill(" Ada_King ");
    await page.getByRole("button", { name: "Change Handle" }).click();

    await expect.element(page.getByText("@ada_king")).toBeVisible();
    await expect.element(field).not.toBeInTheDocument();
    expect(bodies(sent)).toStrictEqual([{ handle: "ada_king" }]);
  });

  it("closes on Escape without sending anything", async () => {
    const sent = serveHandle();
    await renderAccountPage();

    const field = await openHandleForm();
    await field.fill("ada_king");
    await userEvent.keyboard("{Escape}");

    await expect.element(field).not.toBeInTheDocument();
    await expect.element(page.getByText("@ada")).toBeVisible();
    expect(sent).toStrictEqual([]);
  });

  it("refuses a Handle that breaks the rules without sending it", async () => {
    const sent = serveHandle();
    await renderAccountPage();

    await changeHandle("ada-king");

    await expect
      .element(
        page.getByText(
          "Start with a letter, then use only letters, digits and underscores."
        )
      )
      .toBeVisible();
    expect(sent).toStrictEqual([]);
  });

  it("says on the field when the Handle is already used", async () => {
    serveHandle({ body: { _tag: "HandleAlreadyUsed" }, status: 409 });
    await renderAccountPage();

    const field = await changeHandle("grace");

    await expect
      .element(page.getByText("This handle is taken. Pick another one."))
      .toBeVisible();
    await expect.element(field).toBeVisible();
  });

  it("says so when the server fails to save it", async () => {
    serveHandle({ body: {}, status: 500 });
    await renderAccountPage();

    await changeHandle("ada_king");

    // The visible error, ahead of the form's screen-reader <output>, which says it a frame later.
    await expect
      .element(
        page.getByText("Could not change your Handle. Try again.").first()
      )
      .toBeVisible();
  });
});
