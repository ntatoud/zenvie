import type { ReactElement } from "react";
import { useState } from "react";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { getLocale, overwriteGetLocale } from "@zenvie/i18n/runtime";
import { DatePicker } from "@zenvie/ui/date-picker";
import { elementOf } from "@zenvie/ui/testing/dom";

const englishLocale = getLocale;

function inFrench(): void {
  overwriteGetLocale(() => "fr");
  onTestFinished(() => {
    overwriteGetLocale(englishLocale);
  });
}

type OnValueChange = (value: string | null) => void;

function DueDate(
  props: Readonly<{
    initial?: string | null;
    invalid?: boolean;
    onValueChange?: OnValueChange;
  }>
): ReactElement {
  const [value, setValue] = useState<string | null>(props.initial ?? null);

  return (
    <DatePicker
      aria-label="Due date"
      aria-invalid={props.invalid}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        props.onValueChange?.(next);
      }}
    />
  );
}

function input(): Locator {
  return page.getByRole("textbox", { name: "Due date" });
}

function trigger(name = "Choose a date"): Locator {
  return page.getByRole("button", { name });
}

function calendar(): Locator {
  return page.getByRole("dialog");
}

function day(name: string): Locator {
  return calendar().getByRole("gridcell", { name });
}

describe("the DatePicker", () => {
  it("picks a day from its calendar, writes it in the input, and gives the focus back to its button", async () => {
    expect.hasAssertions();

    const onValueChange = vi.fn<OnValueChange>();
    await render(
      <DueDate initial="2026-10-16" onValueChange={onValueChange} />
    );

    await trigger().click();
    await expect.element(calendar()).toBeVisible();
    await expect
      .element(calendar().getByRole("heading"))
      .toHaveTextContent("October 2026");

    await day("Tuesday, October 20, 2026").click();

    expect(onValueChange).toHaveBeenLastCalledWith("2026-10-20");
    await expect.element(input()).toHaveValue("10/20/2026");
    await expect.element(calendar()).not.toBeInTheDocument();
    await expect.element(trigger()).toHaveFocus();
  });

  it("fills the picked day in the primary color, and no other", async () => {
    expect.hasAssertions();

    await render(<DueDate initial="2026-10-16" />);

    await trigger().click();
    const picked = day("Friday, October 16, 2026").element();
    const other = day("Tuesday, October 20, 2026").element();

    await expect
      .poll(() => getComputedStyle(picked).backgroundColor)
      .not.toBe(getComputedStyle(other).backgroundColor);
  });

  it("moves by day, week and month from the keyboard, picks with Enter, and closes on Escape", async () => {
    expect.hasAssertions();

    const onValueChange = vi.fn<OnValueChange>();
    await render(
      <DueDate initial="2026-10-16" onValueChange={onValueChange} />
    );

    await userEvent.click(trigger());
    await expect.element(calendar()).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(calendar()).not.toBeInTheDocument();
    await expect.element(trigger()).toHaveFocus();
    expect(onValueChange).not.toHaveBeenCalled();

    await userEvent.keyboard("{Enter}");
    await expect.element(day("Friday, October 16, 2026")).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}{ArrowDown}{PageDown}");
    await expect.element(day("Tuesday, November 24, 2026")).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    expect(onValueChange).toHaveBeenLastCalledWith("2026-11-24");
    await expect.element(calendar()).not.toBeInTheDocument();
    await expect.element(trigger()).toHaveFocus();
  });

  it("takes a typed date once the input loses the focus", async () => {
    expect.hasAssertions();

    const onValueChange = vi.fn<OnValueChange>();
    await render(<DueDate onValueChange={onValueChange} />);

    await userEvent.fill(input(), "2026-12-25");
    await userEvent.tab();

    expect(onValueChange).toHaveBeenLastCalledWith("2026-12-25");
    await expect.element(input()).toHaveValue("12/25/2026");
  });

  it("clears the date with its Clear button, which shows only with a date", async () => {
    expect.hasAssertions();

    const onValueChange = vi.fn<OnValueChange>();
    await render(
      <DueDate initial="2026-10-16" onValueChange={onValueChange} />
    );

    await page.getByRole("button", { name: "Clear the date" }).click();

    expect(onValueChange).toHaveBeenLastCalledWith(null);
    await expect.element(input()).toHaveValue("");
    await expect
      .element(page.getByRole("button", { name: "Clear the date" }))
      .not.toBeInTheDocument();
  });

  it("jumps to another month and year from its selects, and picks a day there", async () => {
    expect.hasAssertions();

    const onValueChange = vi.fn<OnValueChange>();
    await render(
      <DueDate initial="2026-10-16" onValueChange={onValueChange} />
    );

    await trigger().click();
    await userEvent.selectOptions(
      calendar().getByRole("combobox", { name: "Month" }),
      "March"
    );
    await userEvent.selectOptions(
      calendar().getByRole("combobox", { name: "Year" }),
      "2030"
    );
    await expect
      .element(calendar().getByRole("grid"))
      .toHaveAccessibleName("March 2030");

    await day("Friday, March 15, 2030").click();

    expect(onValueChange).toHaveBeenLastCalledWith("2030-03-15");
  });

  it("speaks French, with French month and weekday names, when the Language is French", async () => {
    expect.hasAssertions();

    inFrench();
    await render(<DueDate initial="2026-10-16" />);

    await expect.element(input()).toHaveValue("16/10/2026");
    await trigger("Choisir une date").click();
    await expect
      .element(calendar().getByRole("heading"))
      .toHaveTextContent("octobre 2026");
    await expect
      .element(calendar().getByRole("columnheader", { name: "lundi" }))
      .toBeVisible();
    await expect
      .element(calendar().getByRole("button", { name: "Mois précédent" }))
      .toBeVisible();
    await expect
      .element(calendar().getByRole("button", { name: "Mois suivant" }))
      .toBeVisible();
    await expect
      .element(calendar().getByRole("combobox", { name: "Mois" }))
      .toHaveDisplayValue("octobre");
    await expect
      .element(calendar().getByRole("combobox", { name: "Année" }))
      .toHaveDisplayValue("2026");
  });

  it("rings an invalid date in the destructive color, as the other inputs", async () => {
    expect.hasAssertions();

    await render(<DueDate invalid />);

    await expect.element(input()).toHaveAttribute("aria-invalid", "true");
    const group = input().element().closest("[data-slot=input-group]");
    expect(getComputedStyle(elementOf(HTMLElement, group)).boxShadow).not.toBe(
      "none"
    );
  });

  it("draws no ring around a valid date", async () => {
    expect.hasAssertions();

    await render(<DueDate initial="2026-10-16" />);

    const group = input().element().closest("[data-slot=input-group]");
    expect(getComputedStyle(elementOf(HTMLElement, group)).boxShadow).toBe(
      "none"
    );
  });
});
