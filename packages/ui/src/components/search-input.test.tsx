import { createAgent } from "@ui-sdk/react/agent";
import { describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";
import type { RenderResult } from "vitest-browser-react";

import { SearchInput } from "@zenvie/ui/search-input";
import { slot } from "@zenvie/ui/testing/dom";

const agent = createAgent();
const delay = 50;

function searchbox(): Locator {
  return page.getByRole("searchbox", { name: "Search users" });
}

function clear(): Locator {
  return page.getByRole("button", { name: "Clear search" });
}

async function setup(
  props: Readonly<{ defaultValue?: string; delay?: number }> = {}
): Promise<{ onSearch: Mock<(search: string) => void>; screen: RenderResult }> {
  const onSearch = vi.fn<(search: string) => void>();

  const screen = await render(
    <SearchInput
      aria-label="Search users"
      delay={delay}
      onSearch={onSearch}
      {...props}
    />
  );

  return { onSearch, screen };
}

async function pause(ms: number): Promise<null> {
  const { promise, resolve } = Promise.withResolvers<null>();
  setTimeout(() => {
    resolve(null);
  }, ms);

  return await promise;
}

describe("the SearchInput, when it searches", () => {
  it("searches once, with the text trimmed, when the typing pauses", async () => {
    expect.hasAssertions();

    const searches: string[] = [];
    const searched = Promise.withResolvers<null>();
    await render(
      <SearchInput
        aria-label="Search users"
        delay={delay}
        onSearch={(search) => {
          searches.push(search);
          searched.resolve(null);
        }}
      />
    );

    await userEvent.type(searchbox(), " Ada ");
    await searched.promise;

    expect(searches).toStrictEqual(["Ada"]);
  });

  it("does not search before the typing pauses", async () => {
    expect.hasAssertions();

    const { onSearch } = await setup({ delay: 10_000 });

    await userEvent.type(searchbox(), "Ada");
    await pause(delay * 2);

    expect(onSearch).not.toHaveBeenCalled();
  });

  it("searches at once on Enter", async () => {
    expect.hasAssertions();

    const { onSearch } = await setup({ delay: 10_000 });

    await userEvent.type(searchbox(), "Ada{Enter}");

    expect(onSearch).toHaveBeenCalledExactlyOnceWith("Ada");
  });
});

describe("the SearchInput, when it does not search", () => {
  it("searches at once for nothing when the text is cleared", async () => {
    expect.hasAssertions();

    const { onSearch } = await setup({ defaultValue: "Ada", delay: 10_000 });
    await expect.element(searchbox()).toHaveValue("Ada");

    await userEvent.clear(searchbox());

    expect(onSearch).toHaveBeenCalledExactlyOnceWith("");
  });

  it("does not search again for the text it last searched", async () => {
    expect.hasAssertions();

    const { onSearch } = await setup({ defaultValue: "Ada" });

    await userEvent.type(searchbox(), " {Enter}");
    await userEvent.type(searchbox(), "x{Backspace}");
    await pause(delay * 3);

    expect(onSearch).not.toHaveBeenCalled();
  });

  it("does not search once it is gone", async () => {
    expect.hasAssertions();

    // A delay well above the typing, so only the unmount can cancel the search.
    const pending = 400;
    const { onSearch, screen } = await setup({ delay: pending });

    await userEvent.type(searchbox(), "Ada");
    await screen.unmount();
    await pause(pending * 2);

    expect(onSearch).not.toHaveBeenCalled();
  });
});

describe("the SearchInput, its Clear button", () => {
  it("shows Clear only while there is text", async () => {
    expect.hasAssertions();

    await setup();
    await expect.element(clear()).not.toBeInTheDocument();

    await userEvent.type(searchbox(), "Ada");
    await expect.element(clear()).toBeVisible();

    await userEvent.clear(searchbox());
    await expect.element(clear()).not.toBeInTheDocument();
  });

  it("empties the input, puts the focus back in it, and searches for nothing at once on Clear", async () => {
    expect.hasAssertions();

    const { onSearch } = await setup({ defaultValue: "Ada", delay: 10_000 });

    await userEvent.click(clear());

    await expect.element(searchbox()).toHaveValue("");
    await expect.element(searchbox()).toHaveFocus();
    await expect.element(clear()).not.toBeInTheDocument();
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("");
  });

  it("clears from the keyboard", async () => {
    expect.hasAssertions();

    const { onSearch } = await setup({ defaultValue: "Ada", delay: 10_000 });

    await userEvent.click(searchbox());
    await userEvent.keyboard("{Tab}{Enter}");

    await expect.element(searchbox()).toHaveValue("");
    await expect.element(searchbox()).toHaveFocus();
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("");
  });
});

describe("the SearchInput, its value and focus", () => {
  it("shows a new defaultValue and the Clear button that goes with it", async () => {
    expect.hasAssertions();

    const onSearch = vi.fn<(search: string) => void>();

    const screen = await render(
      <SearchInput
        aria-label="Search users"
        onSearch={onSearch}
        defaultValue=""
      />
    );

    await expect.element(clear()).not.toBeInTheDocument();

    await screen.rerender(
      <SearchInput
        aria-label="Search users"
        onSearch={onSearch}
        defaultValue="Ada"
      />
    );

    await expect.element(searchbox()).toHaveValue("Ada");
    await expect.element(clear()).toBeVisible();
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("rings the frame while the input has the keyboard focus", async () => {
    expect.hasAssertions();

    await setup();
    const frame = slot("input-group");

    function ring(): string {
      return getComputedStyle(frame).boxShadow;
    }

    const resting = ring();

    await userEvent.keyboard("{Tab}");

    await expect.element(searchbox()).toHaveFocus();
    expect(ring()).not.toBe(resting);
  });
});

describe("the SearchInput, for an agent", () => {
  it("lets an agent find, fill, and clear the search", async () => {
    expect.hasAssertions();

    await setup({ delay: 10_000 });

    const labels = agent
      .snapshot()
      .filter((entry) => entry.offPage !== true)
      .map((entry) => entry.label);

    expect(labels).toContain("Search users");

    const filled = await agent.act({
      steps: [{ action: "setValue", args: ["Ada"], ref: "Search users" }],
    });

    expect(filled.error?.message).toBeUndefined();
    await expect.element(searchbox()).toHaveValue("Ada");

    const cleared = await agent.act({
      steps: [{ action: "clear", ref: "Search users" }],
    });

    expect(cleared.error?.message).toBeUndefined();
    await expect.element(searchbox()).toHaveValue("");
  });
});
