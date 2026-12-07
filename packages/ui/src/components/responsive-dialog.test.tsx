import { useState } from "react";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Button } from "@zenvie/ui/button";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
  useResponsiveDialogController,
} from "@zenvie/ui/responsive-dialog";

const onOpenChange = vi.fn<(open: boolean) => void>();

function Example() {
  const controller = useResponsiveDialogController();

  return (
    <>
      <Button onClick={async () => await controller.open()}>Rename</Button>
      <ResponsiveDialog controller={controller} onOpenChange={onOpenChange}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Rename</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              Give the list a new name.
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <input aria-label="Name" />
          <ResponsiveDialogFooter>
            <Button onClick={() => controller.close()}>Save</Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}

async function openAt(width: number) {
  onTestFinished(() => {
    onOpenChange.mockClear();
  });

  await page.viewport(width, 800);
  await render(<Example />);
  await page.getByRole("button", { name: "Rename" }).click();
}

const dialog = () => page.getByRole("dialog", { name: "Rename" });

describe("the ResponsiveDialog, when it opens", () => {
  it.each([
    ["a laptop", 1280],
    ["a phone", 390],
  ])(
    "on %s, opens from its controller, named and described",
    async (_, width) => {
      expect.hasAssertions();

      await openAt(width);

      await expect.element(dialog()).toBeVisible();
      await expect
        .element(dialog())
        .toHaveAccessibleDescription("Give the list a new name.");
      expect(onOpenChange).toHaveBeenLastCalledWith(true);
    }
  );

  it("is a centered dialog on a laptop", async () => {
    expect.hasAssertions();

    await openAt(1280);

    const box = dialog().element().getBoundingClientRect();

    expect(box.top).toBeGreaterThan(0);
    expect(Math.round(box.left + box.width / 2)).toBe(640);
    await expect
      .element(page.getByRole("heading", { name: "Rename" }))
      .toHaveStyle({ textAlign: "start" });
  });
});

describe("the ResponsiveDialog, its card and its closing", () => {
  it("is a card over the bottom edge on a phone", async () => {
    expect.hasAssertions();

    await openAt(390);

    await expect.element(dialog()).toBeVisible();
    await vi.waitFor(() => {
      const box = dialog()
        .element()
        .querySelector("[data-slot=drawer-card]")
        ?.getBoundingClientRect();

      expect(Math.round(box?.bottom ?? 0)).toBe(792);
    });
  });

  it.each([
    ["a laptop", 1280],
    ["a phone", 390],
  ])("on %s, closes from its controller and from Escape", async (_, width) => {
    expect.hasAssertions();

    await openAt(width);
    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);

    await page.getByRole("button", { name: "Rename" }).click();
    await expect.element(dialog()).toBeVisible();
    await userEvent.keyboard("{Escape}");

    await expect.element(dialog()).not.toBeInTheDocument();
  });
});

function Lists() {
  const controller = useResponsiveDialogController<string>();

  return (
    <>
      {["Birthday", "Wedding"].map((name) => (
        <Button
          key={name}
          onClick={async () => await controller.open({ payload: name })}
        >
          {`Rename ${name}`}
        </Button>
      ))}
      <ResponsiveDialog controller={controller}>
        <ResponsiveDialogContent<string>>
          {({ payload }) => (
            <ResponsiveDialogHeader>
              <ResponsiveDialogTitle>{`Rename ${payload ?? ""}`}</ResponsiveDialogTitle>
            </ResponsiveDialogHeader>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}

describe("the ResponsiveDialog, opened with a payload", () => {
  it.each([
    ["a laptop", 1280],
    ["a phone", 390],
  ])(
    "on %s, shows the payload of each open, and gives the focus back to what opened it",
    async (_, width) => {
      expect.hasAssertions();

      await page.viewport(width, 800);
      await render(<Lists />);

      await page.getByRole("button", { name: "Rename Wedding" }).click();
      await expect
        .element(page.getByRole("dialog", { name: "Rename Wedding" }))
        .toBeVisible();
      await userEvent.keyboard("{Escape}");
      await expect
        .element(page.getByRole("button", { name: "Rename Wedding" }))
        .toHaveFocus();
      await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();

      await page.getByRole("button", { name: "Rename Birthday" }).click();
      await expect
        .element(page.getByRole("dialog", { name: "Rename Birthday" }))
        .toBeVisible();
    }
  );
});

function Stacked() {
  const [open, setOpen] = useState(false);
  const child = useResponsiveDialogController();

  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
        }}
      >
        Details
      </Button>
      <ResponsiveDialog onOpenChange={setOpen} open={open}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Details</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
          <ResponsiveDialogTrigger className="" controller={child}>
            Edit
          </ResponsiveDialogTrigger>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
      <ResponsiveDialog controller={child}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Edit</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}

describe("the ResponsiveDialog, stacked on another", () => {
  it.each([
    ["a laptop", 1280],
    ["a phone", 390],
  ])(
    "on %s, closes both on two quick presses outside, the second during the first one's exit",
    async (_, width) => {
      expect.hasAssertions();

      await page.viewport(width, 800);
      await render(<Stacked />);
      await page.getByRole("button", { name: "Details" }).click();
      await page.getByRole("button", { name: "Edit" }).click();
      await expect
        .element(page.getByRole("dialog", { name: "Edit" }))
        .toBeVisible();

      await userEvent.click(document.body, { position: { x: 10, y: 10 } });
      await userEvent.click(document.body, { position: { x: 10, y: 10 } });

      await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
    }
  );
});
