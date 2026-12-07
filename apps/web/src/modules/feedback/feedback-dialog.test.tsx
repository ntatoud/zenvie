import { Schema } from "effect";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { FeedbackInput } from "@zenvie/contracts/feedback/feedback";

import { bodies, stubApi } from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";
import { renderAccountPage } from "#/modules/account/testing/render-account-page.tsx";

const decodeFeedback = Schema.decodeUnknownSync(FeedbackInput);

/**
 * Answers the Feedback endpoint as the server would, with `answer` for an
 * issue filed or a refusal. Without `answer`, it answers as a local run does:
 * no issue filed. Returns the requests the page sent to it.
 */
const serveFeedback = (answer?: Answer) =>
  stubApi(() => answer ?? { body: { issueUrl: null }, status: 200 });

const dialog = () => page.getByRole("dialog");

const message = () => dialog().getByRole("textbox", { name: "Your message" });

const openFeedback = async () => {
  await page.getByRole("button", { name: "Send feedback" }).click();
};

const sendFeedback = async (kind: string, text: string) => {
  await openFeedback();
  await dialog().getByRole("radio", { name: kind }).click();
  await message().fill(text);
  await dialog().getByRole("button", { name: "Send" }).click();
};

describe("sending feedback from the Account page", () => {
  it("warns that it becomes a public issue, before anything is written", async () => {
    serveFeedback();
    await renderAccountPage();

    await openFeedback();

    await expect
      .element(
        dialog().getByText(
          "Your message will be published as a public issue on GitHub. Don't include personal information."
        )
      )
      .toBeVisible();
    await expect
      .element(dialog().getByRole("radio", { name: "Bug" }))
      .toBeChecked();
    await expect
      .element(dialog().getByRole("radio", { name: "Idea" }))
      .toBeVisible();
    await expect
      .element(dialog().getByRole("radio", { name: "Other" }))
      .toBeVisible();
  });

  it("sends the kind, the trimmed text and where it was sent from, then thanks and closes", async () => {
    const sent = serveFeedback();
    globalThis.__APP_VERSION__ = "1.4.0";
    onTestFinished(() => {
      globalThis.__APP_VERSION__ = undefined;
    });
    await renderAccountPage();

    await sendFeedback("Idea", "  A dark mode for the share page.  ");

    await expect
      .element(page.getByText("Thanks, your feedback is sent."))
      .toBeVisible();
    await expect.element(dialog()).not.toBeInTheDocument();
    const feedback = bodies(sent).map((body) => decodeFeedback(body));
    expect(feedback.map(({ kind, text }) => ({ kind, text }))).toStrictEqual([
      { kind: "idea", text: "A dark mode for the share page." },
    ]);
    // The test browser is a desktop Chromium, in a tab.
    const contexts = feedback.map(({ context }) => context);
    expect(contexts[0]?.browser).toMatch(/^Chrome \d+$/u);
    expect(contexts[0]?.os).toMatch(/^(?:macOS|Linux|Windows)$/u);
    expect(
      contexts.map(({ device, display, locale, route, version }) => ({
        device,
        display,
        locale,
        route,
        version,
      }))
    ).toStrictEqual([
      {
        device: "desktop",
        display: "tab",
        locale: "en",
        route: "/",
        version: "1.4.0",
      },
    ]);
  });

  it("links the thanks to the issue it filed, in a new tab", async () => {
    serveFeedback({
      body: { issueUrl: "https://github.com/ntatoud/zenvie/issues/400" },
      status: 200,
    });
    await renderAccountPage();

    await sendFeedback("Bug", "The share link opens a blank page.");

    const link = page
      .getByRole("listitem", { name: "Thanks, your feedback is sent." })
      .getByRole("link", { name: "See the issue" });

    await expect
      .element(link)
      .toHaveAttribute("href", "https://github.com/ntatoud/zenvie/issues/400");
    await expect.element(link).toHaveAttribute("target", "_blank");
  });

  it("offers no link where no issue is filed", async () => {
    serveFeedback();
    await renderAccountPage();

    await sendFeedback("Bug", "The share link opens a blank page.");

    const thanks = page.getByRole("listitem", {
      name: "Thanks, your feedback is sent.",
    });

    await expect.element(thanks).toBeVisible();
    await expect.element(thanks.getByRole("link")).not.toBeInTheDocument();
  });

  it("refuses a text under 10 characters without sending it", async () => {
    const sent = serveFeedback();
    await renderAccountPage();

    await sendFeedback("Bug", "Broken");

    await expect
      .element(dialog().getByText("Write at least 10 characters."))
      .toBeVisible();
    expect(sent).toStrictEqual([]);
  });

  it("says when the User can send again, past the limit", async () => {
    serveFeedback({
      body: {
        _tag: "FeedbackLimitReached",
        retryAt: "2026-12-05T12:00:00.000Z",
      },
      status: 429,
    });
    await renderAccountPage();

    await sendFeedback("Bug", "The share link opens a blank page.");

    await expect
      .element(
        dialog()
          .getByText(
            /^You sent a lot of feedback today\. You can send more from Dec 5, 2026/u
          )
          .first()
      )
      .toBeVisible();
    await expect.element(message()).toBeVisible();
  });

  it("says GitHub failed and keeps the message, when it could not file the issue", async () => {
    serveFeedback({ body: { _tag: "FeedbackNotFiled" }, status: 502 });
    await renderAccountPage();

    await sendFeedback("Bug", "The share link opens a blank page.");

    await expect
      .element(
        dialog()
          .getByText("GitHub could not take your feedback. Try again.")
          .first()
      )
      .toBeVisible();
    await expect
      .element(message())
      .toHaveValue("The share link opens a blank page.");
  });

  it("says so when the server fails to send it", async () => {
    serveFeedback({ body: {}, status: 500 });
    await renderAccountPage();

    await sendFeedback("Other", "Just saying hello to the team.");

    // The visible error, ahead of the form's screen-reader <output>, which says it a frame later.
    await expect
      .element(
        dialog().getByText("Could not send your feedback. Try again.").first()
      )
      .toBeVisible();
  });
});
