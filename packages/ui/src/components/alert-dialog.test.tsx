import { checkPattern } from "@ui-sdk/core/testing";
import type { ReactElement } from "react";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { Mock } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogConfirm,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  useConfirm,
} from "@zenvie/ui/alert-dialog";
import { Button } from "@zenvie/ui/button";

function DeleteUser(props: Readonly<{ onDelete: () => void }>): ReactElement {
  const [open, setOpen] = useState(false);

  function header(): ReactElement {
    return (
      <AlertDialogHeader>
        <AlertDialogTitle>Delete Ada?</AlertDialogTitle>
        <AlertDialogDescription>
          She loses access at once.
        </AlertDialogDescription>
      </AlertDialogHeader>
    );
  }

  function footer(): ReactElement {
    return (
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={props.onDelete}>
          Delete
        </AlertDialogAction>
        <AlertDialogAction
          onClick={() => {
            setOpen(false);
          }}
        >
          Done
        </AlertDialogAction>
      </AlertDialogFooter>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button />}>Delete user</AlertDialogTrigger>
      <AlertDialogContent>
        {header()}
        {footer()}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function trigger(): Locator {
  return page.getByRole("button", { name: "Delete user" });
}

function dialog(): Locator {
  return page.getByRole("alertdialog", { name: "Delete Ada?" });
}

async function openDialog(): Promise<Mock<() => void>> {
  const onDelete = vi.fn<() => void>();
  await render(<DeleteUser onDelete={onDelete} />);
  await trigger().click();
  await expect.element(dialog()).toBeVisible();

  return onDelete;
}

describe("the AlertDialog", () => {
  it("follows the alert dialog pattern, described by its description", async () => {
    expect.hasAssertions();

    await openDialog();

    await checkPattern(dialog().element(), "alertdialog");
    await expect
      .element(dialog())
      .toHaveAccessibleDescription("She loses access at once.");
  });

  it("closes on Cancel, without acting, and gives the focus back to its trigger", async () => {
    expect.hasAssertions();

    const onDelete = await openDialog();

    await page.getByRole("button", { name: "Cancel" }).click();

    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(trigger()).toHaveFocus();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("stays open on its action, which the caller closes", async () => {
    expect.hasAssertions();

    const onDelete = await openDialog();

    await page.getByRole("button", { exact: true, name: "Delete" }).click();
    expect(onDelete).toHaveBeenCalledOnce();
    await expect.element(dialog()).toBeVisible();

    await page.getByRole("button", { name: "Done" }).click();
    await expect.element(dialog()).not.toBeInTheDocument();
    await expect.element(trigger()).toHaveFocus();
  });

  it("closes on Escape", async () => {
    expect.hasAssertions();

    await openDialog();

    await userEvent.keyboard("{Escape}");

    await expect.element(dialog()).not.toBeInTheDocument();
  });
});

function DeleteUsers(
  props: Readonly<{ onAnswer: (name: string, yes: boolean) => void }>
): ReactElement {
  const confirm = useConfirm<string>();

  return (
    <>
      {["Ada", "Grace"].map((name) => (
        <Button
          key={name}
          onClick={async () => {
            props.onAnswer(name, await confirm(name));
          }}
        >
          {`Delete ${name}`}
        </Button>
      ))}
      <AlertDialog controller={confirm.controller}>
        <AlertDialogContent<string>>
          {({ payload }) => (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{`Delete ${payload ?? ""}?`}</AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogConfirm variant="destructive">
                  Delete
                </AlertDialogConfirm>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

describe("the AlertDialog of a confirm", () => {
  it("asks about its payload, answers yes on its confirm and no on Cancel, and gives the focus back", async () => {
    expect.hasAssertions();

    const answers: [string, boolean][] = [];
    let answered = Promise.withResolvers<null>();

    const onAnswer = (name: string, yes: boolean): void => {
      answers.push([name, yes]);
      answered.resolve(null);
    };

    await render(<DeleteUsers onAnswer={onAnswer} />);

    await page.getByRole("button", { name: "Delete Grace" }).click();
    await page
      .getByRole("alertdialog", { name: "Delete Grace?" })
      .getByRole("button", { name: "Delete" })
      .click();
    await answered.promise;
    expect(answers.at(-1)).toStrictEqual(["Grace", true]);
    answered = Promise.withResolvers<null>();
    await expect
      .element(page.getByRole("button", { name: "Delete Grace" }))
      .toHaveFocus();

    await expect.element(page.getByRole("alertdialog")).not.toBeInTheDocument();
    await page.getByRole("button", { name: "Delete Ada" }).click();
    await page
      .getByRole("alertdialog", { name: "Delete Ada?" })
      .getByRole("button", { name: "Cancel" })
      .click();
    await answered.promise;
    expect(answers.at(-1)).toStrictEqual(["Ada", false]);
  });
});
