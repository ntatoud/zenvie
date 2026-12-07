import { checkPattern } from "@ui-sdk/core/testing";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Field } from "@zenvie/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@zenvie/ui/select";
import { elementOf } from "@zenvie/ui/testing/dom";

type OnValueChange = (value: string | null) => void;

const roles: Readonly<{ label: string; value: string }>[] = [
  { label: "Admin", value: "admin" },
  { label: "Member", value: "member" },
  { label: "Guest", value: "guest" },
];

function ignore() {}

function RoleSelect({
  onValueChange = ignore,
}: Readonly<{ onValueChange?: OnValueChange }>) {
  return (
    <Select
      items={roles}
      placeholder="Pick a role"
      onValueChange={onValueChange}
    >
      <SelectTrigger aria-label="Role">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {roles.map((role) => (
          <SelectItem key={role.value} value={role.value}>
            {role.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

async function setup(onValueChange: OnValueChange = ignore) {
  return await render(<RoleSelect onValueChange={onValueChange} />);
}

function trigger() {
  return page.getByRole("combobox", { name: "Role" });
}

describe("the Select, its list", () => {
  it("opens a list as wide as its trigger in a Field, not as the page", async () => {
    expect.hasAssertions();

    await page.viewport(1280, 800);
    await render(
      <Field className="w-48">
        <RoleSelect />
      </Field>
    );

    await trigger().click();
    const listbox = page.getByRole("listbox");
    await expect.element(listbox).toBeVisible();

    await expect
      .poll(() => listbox.element().getBoundingClientRect().width)
      .toBe(trigger().element().getBoundingClientRect().width);
  });

  it.fails("follows the combobox pattern", async () => {
    expect.hasAssertions();

    const screen = await setup();

    await expect(
      checkPattern(screen.container, "combobox")
    ).resolves.toBeUndefined();
  });

  it("opens a list that follows the listbox pattern", async () => {
    expect.hasAssertions();

    await setup();
    await trigger().click();
    const listbox = page.getByRole("listbox");
    await expect.element(listbox).toBeVisible();

    await checkPattern(listbox.element(), "listbox");
  });
});

describe("the Select, its value", () => {
  it("shows its placeholder", async () => {
    expect.hasAssertions();

    await setup();

    await expect.element(trigger()).toHaveTextContent("Pick a role");
  });

  it("shows the label of the option chosen with the keyboard", async () => {
    expect.hasAssertions();

    const onValueChange = vi.fn<OnValueChange>();
    await setup(onValueChange);

    await userEvent.keyboard("{Tab}{ArrowDown}");
    await expect.element(page.getByRole("listbox")).toBeVisible();
    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(
      "member",
      expect.anything()
    );
    await expect.element(page.getByRole("listbox")).not.toBeInTheDocument();
    await expect.element(trigger()).toHaveTextContent("Member");
    await expect.element(trigger()).toHaveFocus();
  });

  it("marks the chosen option, and names options without their check", async () => {
    expect.hasAssertions();

    await setup();
    await trigger().click();
    await page.getByRole("option", { name: "Guest" }).click();

    await trigger().click();

    const guest = page.getByRole("option", { exact: true, name: "Guest" });
    await expect.element(guest).toHaveAttribute("aria-selected", "true");
    await expect
      .element(elementOf(SVGElement, guest.element().querySelector("svg")))
      .toBeVisible();
    await expect
      .element(page.getByRole("option", { name: "Admin" }))
      .toHaveAttribute("aria-selected", "false");
  });
});
