import { RiEyeLine } from "@remixicon/react";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";
import type { RenderResult } from "vitest-browser-react";

import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@zenvie/ui/password-input";

async function setup(): Promise<RenderResult> {
  return await render(
    <PasswordInput>
      <PasswordInputControl aria-label="Password" />
      <PasswordInputToggle aria-label="Show password">
        <RiEyeLine aria-hidden="true" />
      </PasswordInputToggle>
    </PasswordInput>
  );
}

function input(): Locator {
  return page.getByLabelText("Password", { exact: true });
}

function toggle(): Locator {
  return page.getByRole("button", { name: "Show password" });
}

describe("the PasswordInput", () => {
  it("hides the password until its toggle shows it, and says which it does", async () => {
    expect.hasAssertions();

    await setup();
    await userEvent.type(input(), "hunter2");
    await expect.element(input()).toHaveAttribute("type", "password");
    await expect.element(toggle()).toHaveAttribute("aria-pressed", "false");

    await toggle().click();

    await expect.element(input()).toHaveAttribute("type", "text");
    await expect.element(input()).toHaveValue("hunter2");
    await expect.element(toggle()).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles from the keyboard, after the input in the tab order", async () => {
    expect.hasAssertions();

    await setup();

    await userEvent.keyboard("{Tab}{Tab}");
    await expect.element(toggle()).toHaveFocus();
    await userEvent.keyboard(" ");

    await expect.element(input()).toHaveAttribute("type", "text");
  });
});
