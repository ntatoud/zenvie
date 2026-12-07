import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { AnchorButton } from "@zenvie/ui/anchor-button";
import { elementOf } from "@zenvie/ui/testing/dom";

describe("the AnchorButton", () => {
  it("is a link to its href, which runs its onClick", async () => {
    expect.hasAssertions();

    let clicks = 0;

    const onClick = (event: React.MouseEvent): void => {
      clicks += 1;
      event.preventDefault();
    };

    await render(
      <AnchorButton href="/next" onClick={onClick}>
        Next
      </AnchorButton>
    );

    const link = page.getByRole("link", { name: "Next" });
    await expect.element(link).toHaveAttribute("href", "/next");
    await link.click();
    expect(clicks).toBe(1);
  });

  it("once disabled, has no href, says so, looks it, and does nothing on a click", async () => {
    expect.hasAssertions();

    let clicks = 0;

    const onClick = (): void => {
      clicks += 1;
    };

    await render(
      <AnchorButton href="/next" onClick={onClick} disabled>
        Next
      </AnchorButton>
    );

    const link = page.getByRole("link", { name: "Next" });
    await expect.element(link).toHaveAttribute("aria-disabled", "true");
    const element = elementOf(HTMLAnchorElement, link.element());
    expect(element.hasAttribute("href")).toBeFalsy();
    expect(getComputedStyle(element).opacity).toBe("0.5");
    expect(getComputedStyle(element).pointerEvents).toBe("none");

    // Pointer events are off: a click from script still reaches it.
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    element.dispatchEvent(click);
    expect(click.defaultPrevented).toBeTruthy();
    expect(clicks).toBe(0);
  });
});
