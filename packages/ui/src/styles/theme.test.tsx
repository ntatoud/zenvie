import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { cdp, page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

type ColorScheme = "light" | "dark";

async function emulateColorScheme(value: ColorScheme): Promise<void> {
  await cdp().send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value }],
  });
}

// `null` is a page whose root has no `data-color-scheme`, as before the Preferences are read.
async function setup(
  choice: "system" | ColorScheme | null,
  system: ColorScheme
): Promise<{ background: () => string; isDarkVariant: () => boolean }> {
  onTestFinished(async () => {
    delete document.documentElement.dataset["colorScheme"];
    await emulateColorScheme("light");
  });
  await emulateColorScheme(system);

  if (choice !== null) {
    document.documentElement.dataset["colorScheme"] = choice;
  }

  await render(
    <div data-testid="box" className="bg-background dark:border-2">
      Box
    </div>
  );
  const box = page.getByTestId("box").element();

  return {
    background: () => getComputedStyle(box).backgroundColor,
    isDarkVariant: () => getComputedStyle(box).borderTopWidth === "2px",
  };
}

/** The Feature flag marks the page until the test ends. */
function markChristmas(): void {
  onTestFinished(() => {
    delete document.documentElement.dataset["christmasTheme"];
  });
  document.documentElement.dataset["christmasTheme"] = "";
}

const lightBackground = "oklch(0.985 0.006 95)";
const darkBackground = "oklch(0.17 0.03 275)";
const christmasLightBackground = "oklch(0.98 0.012 85)";
const christmasDarkBackground = "oklch(0.185 0.03 165)";

describe("the theme, its choice", () => {
  it.each([
    {
      background: lightBackground,
      choice: "light",
      isDark: false,
      system: "dark",
    },
    {
      background: darkBackground,
      choice: "dark",
      isDark: true,
      system: "light",
    },
  ] as const)(
    "is $choice on a $system system",
    async ({ background, choice, isDark, system }) => {
      expect.hasAssertions();
      const box = await setup(choice, system);

      expect(box.background()).toBe(background);
      expect(box.isDarkVariant()).toBe(isDark);
    }
  );

  it.each([
    ["light", lightBackground, false],
    ["dark", darkBackground, true],
  ] as const)(
    "follows a %s system with `system`",
    async (system, background, isDark) => {
      expect.hasAssertions();
      const box = await setup("system", system);

      expect(box.background()).toBe(background);
      expect(box.isDarkVariant()).toBe(isDark);
    }
  );
});

describe("the theme, its system and its parts", () => {
  it.each([
    ["light", lightBackground],
    ["dark", darkBackground],
  ] as const)(
    "follows a %s system without a choice",
    async (system, background) => {
      expect.hasAssertions();
      const box = await setup(null, system);

      expect(box.background()).toBe(background);
    }
  );

  it("gives a part of the page its own scheme", async () => {
    expect.hasAssertions();
    await setup("light", "light");
    await render(
      <div data-color-scheme="dark">
        <div data-testid="part" className="bg-background">
          Part
        </div>
      </div>
    );

    expect(
      getComputedStyle(page.getByTestId("part").element()).backgroundColor
    ).toBe(darkBackground);
  });

  it.each([
    ["light", christmasLightBackground],
    ["dark", christmasDarkBackground],
  ] as const)(
    "dresses for Christmas in %s while its Feature flag marks the page",
    async (choice, background) => {
      expect.hasAssertions();
      markChristmas();
      const box = await setup(choice, "light");

      expect(box.background()).toBe(background);
    }
  );

  it("dresses a part of the page with its own scheme for Christmas too", async () => {
    expect.hasAssertions();
    markChristmas();
    await setup("light", "light");
    await render(
      <div data-color-scheme="dark">
        <div data-testid="part" className="bg-background">
          Part
        </div>
      </div>
    );

    expect(
      getComputedStyle(page.getByTestId("part").element()).backgroundColor
    ).toBe(christmasDarkBackground);
  });
});
