import { checkPattern } from "@ui-sdk/core/testing";
import type { ReactElement } from "react";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Button } from "@zenvie/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  useDialogController,
} from "@zenvie/ui/dialog";

function trigger(): Locator {
  return page.getByRole("button", { name: "Edit profile" });
}

function dialog(): Locator {
  return page.getByRole("dialog", { name: "Profile" });
}

async function open({
  showCloseButton = true,
  footerClose = false,
}: Readonly<{
  showCloseButton?: boolean;
  footerClose?: boolean;
}> = {}): Promise<void> {
  const header = (
    <DialogHeader>
      <DialogTitle>Profile</DialogTitle>
      <DialogDescription>Change your name.</DialogDescription>
    </DialogHeader>
  );

  await render(
    <Dialog>
      <DialogTrigger render={<Button />}>Edit profile</DialogTrigger>
      <DialogContent showCloseButton={showCloseButton}>
        {header}
        <input aria-label="Name" />
        <DialogFooter showCloseButton={footerClose} />
      </DialogContent>
    </Dialog>
  );
  await trigger().click();
  await expect.element(dialog()).toBeVisible();
}

describe("the Dialog", () => {
  it("follows the dialog pattern, named and described by its title and description", async () => {
    expect.hasAssertions();

    await open();

    await checkPattern(dialog().element(), "dialog");
    await expect
      .element(dialog())
      .toHaveAccessibleDescription("Change your name.");
  });

  it("closes on its Close button and gives the focus back to its trigger", async () => {
    expect.hasAssertions();

    await open();

    await page.getByRole("button", { name: "Close" }).click();

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(trigger()).toHaveFocus();
  });

  it("closes on Escape and gives the focus back to its trigger", async () => {
    expect.hasAssertions();

    await open();

    await userEvent.keyboard("{Escape}");

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(trigger()).toHaveFocus();
  });

  it("has no Close button when asked, and one in its footer when asked", async () => {
    expect.hasAssertions();

    await open({ footerClose: true, showCloseButton: false });

    const close = page.getByRole("button", { name: "Close" });
    await expect.element(close).toHaveTextContent("Close");
    expect(close.elements()).toHaveLength(1);

    await close.click();
    await expect.element(dialog()).not.toBeInTheDocument();
  });
});

/** A dialog with no trigger of its own, opened by its controller from another control, as a menu item does. */
function OpenedByController(): ReactElement {
  const profile = useDialogController();

  return (
    <>
      <Button
        onClick={() => {
          void profile.open();
        }}
      >
        Edit profile
      </Button>
      <Dialog controller={profile}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Profile</DialogTitle>
          </DialogHeader>
          <Button
            onClick={() => {
              profile.close();
            }}
          >
            Done
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

describe(useDialogController, () => {
  it("opens and closes a dialog from outside it", async () => {
    await render(<OpenedByController />);

    await trigger().click();
    await expect.element(dialog()).toBeVisible();

    await page.getByRole("button", { name: "Done" }).click();
    await expect.element(dialog()).not.toBeInTheDocument();
  });
});
