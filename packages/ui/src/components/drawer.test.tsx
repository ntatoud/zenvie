import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Button } from "@zenvie/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@zenvie/ui/drawer";
import { Field, FieldLabel } from "@zenvie/ui/field";
import { Input } from "@zenvie/ui/input";

const drawer = () => page.getByRole("dialog", { name: "Share" });

describe("the Drawer, its card", () => {
  it("rises from its trigger as a card over the bottom edge, named and described, and closes from its Close part", async () => {
    expect.hasAssertions();

    await page.viewport(390, 800);
    await render(
      <Drawer>
        <DrawerTrigger render={<Button />}>Open</DrawerTrigger>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Share</DrawerTitle>
            <DrawerDescription>Send the list to a friend.</DrawerDescription>
          </DrawerHeader>
          <DrawerFooter>
            <DrawerClose render={<Button />}>Done</DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
    await page.getByRole("button", { name: "Open" }).click();

    await expect
      .element(drawer())
      .toHaveAccessibleDescription("Send the list to a friend.");
    await vi.waitFor(() => {
      const box = drawerPart("card").getBoundingClientRect();

      expect([Math.round(box.bottom), Math.round(box.width)]).toStrictEqual([
        792, 374,
      ]);
    });
    await expect
      .element(page.getByRole("heading", { name: "Share" }))
      .toHaveStyle({ textAlign: "center" });

    const backdrop = document
      .querySelector("[data-slot=drawer-backdrop]")
      ?.getBoundingClientRect();

    expect([backdrop?.width, backdrop?.height]).toStrictEqual([390, 800]);

    await page.getByRole("button", { name: "Done" }).click();

    await expect.element(drawer()).not.toBeInTheDocument();
  });
});

describe("the Drawer, on a short screen", () => {
  it.each(["pointer", "scroll-snap"] as const)(
    "with the %s driver, fits a long body on a short screen and keeps it clear of the keyboard",
    async (driver) => {
      expect.hasAssertions();

      await page.viewport(390, 500);
      await render(
        <Drawer driver={driver}>
          <DrawerTrigger render={<Button />}>Open</DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Share</DrawerTitle>
            </DrawerHeader>
            <LongForm />
          </DrawerContent>
        </Drawer>
      );
      await page.getByRole("button", { name: "Open" }).click();

      await vi.waitFor(() => {
        expect(cardBox()).toStrictEqual({ bottom: 492, top: 96 });
      });

      const body = drawerPart("body");

      expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);

      // What the drawer sets on its viewport while a 200px keyboard is up.
      const viewport = document.querySelector<HTMLElement>(
        "[data-slot=drawer-viewport]"
      );

      viewport?.style.setProperty("--keyboard-inset", "200px");
      viewport?.style.setProperty("--visual-viewport-height", "300px");

      if (viewport) {
        viewport.dataset["keyboard"] = "";
      }

      await vi.waitFor(() => {
        expect(cardBox()).toStrictEqual({ bottom: 288, top: 12 });
      });
    }
  );
});

describe("the Drawer, its focused field", () => {
  it("brings the label of a focused field into view, not only its control", async () => {
    expect.hasAssertions();

    await page.viewport(390, 500);
    await render(
      <Drawer>
        <DrawerTrigger render={<Button />}>Open</DrawerTrigger>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Share</DrawerTitle>
          </DrawerHeader>
          <LongForm />
        </DrawerContent>
      </Drawer>
    );
    await page.getByRole("button", { name: "Open" }).click();
    await expect.element(drawer()).toBeVisible();

    const body = drawerPart("body");

    body.scrollTop = body.scrollHeight;
    // As a tap on iOS does: ui-sdk focuses without the browser's scroll, then reveals the field itself.
    page
      .getByRole("textbox", { name: "Field 2" })
      .element()
      .focus({ preventScroll: true });

    await vi.waitFor(() => {
      const label = page.getByText("Field 2").element().getBoundingClientRect();

      expect(label.top).toBeGreaterThanOrEqual(
        body.getBoundingClientRect().top
      );
    });
  });
});

const LongForm = () => (
  <div className="flex flex-col gap-6">
    {Array.from({ length: 12 }, (_, index) => (
      <Field key={index}>
        <FieldLabel htmlFor={`field-${index + 1}`}>
          Field {index + 1}
        </FieldLabel>
        <Input id={`field-${index + 1}`} />
      </Field>
    ))}
  </div>
);

const drawerPart = (slot: "body" | "card"): HTMLElement => {
  const part = drawer()
    .element()
    .querySelector<HTMLElement>(`[data-slot=drawer-${slot}]`);

  if (!part) {
    throw new Error(`No drawer-${slot}`);
  }

  return part;
};

const cardBox = () => {
  const box = drawerPart("card").getBoundingClientRect();

  return { bottom: Math.round(box.bottom), top: Math.round(box.top) };
};
