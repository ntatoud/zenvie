import { Schema } from "effect";
import type { ReactElement } from "react";
import { describe, expect, it, onTestFinished } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { validationMessage } from "@zenvie/contracts/validation-message";

import { FieldRefusedError } from "#/field-refused.ts";
import { schemaFormOptions } from "#/schema-form-options.ts";
import { SubmitFailedError } from "#/submit-failed.ts";
import { AccountForm } from "#/testing/account-form.tsx";
import { DateForm } from "#/testing/date-form.tsx";
import { NameForm } from "#/testing/name-form.tsx";
import { PasswordsForm } from "#/testing/passwords-form.tsx";
import { useAppForm } from "#/use-app-form.ts";
import type { FieldComponents } from "#/use-app-form.ts";

function height(element: Element): number {
  return element.getBoundingClientRect().height;
}

type ValueSchema = Schema.Codec<
  { readonly value: string },
  { readonly value: string }
>;

const Required = (message: string): ValueSchema =>
  Schema.Struct({
    value: Schema.String.check(Schema.isNonEmpty({ message })),
  });

// A callback that keeps the arguments of its calls and settles `called` on the first.
function recorder<Args extends unknown[] = []>() {
  const first = Promise.withResolvers<Args>();
  const calls: Args[] = [];

  return {
    called: first.promise,
    calls,
    record: (...args: Args) => {
      calls.push(args);
      first.resolve(args);
    },
  };
}

function rejecting(failure: Error): () => Promise<void> {
  async function submit(): Promise<void> {
    await Promise.resolve();
    throw failure;
  }

  return submit;
}

function ignore(): void {
  // Submits nowhere: the tests that leave out `onSubmit` check the form, not what it sends.
}

function ValueForm({
  schema,
  onSubmit = ignore,
  inDialogFooter = false,
  children,
}: Readonly<{
  schema: ValueSchema;
  onSubmit?: () => void | Promise<void>;
  inDialogFooter?: boolean;
  children: (field: FieldComponents) => ReactElement;
}>): ReactElement {
  const form = useAppForm({
    ...schemaFormOptions(schema, { value: "" }),
    onSubmit,
  });

  const submit = <form.SubmitButton>Save</form.SubmitButton>;

  return (
    <form.AppForm>
      <form.Root className="flex w-80 flex-col gap-2 p-4">
        <form.AppField name="value">{children}</form.AppField>
        {inDialogFooter ? (
          <form.DialogFooter>{submit}</form.DialogFooter>
        ) : (
          submit
        )}
      </form.Root>
    </form.AppForm>
  );
}

function renderDescribedName(field: FieldComponents): ReactElement {
  return (
    <field.Root>
      <field.Label>Name</field.Label>
      <field.Text />
      <field.Description>As others see it.</field.Description>
    </field.Root>
  );
}

function DescribedForm(): ReactElement {
  return (
    <ValueForm schema={Required("Name is required")}>
      {renderDescribedName}
    </ValueForm>
  );
}

const Search = Schema.Struct({ query: Schema.String });

function SearchForm(): ReactElement {
  const form = useAppForm(schemaFormOptions(Search, { query: "" }));

  return (
    <form.AppField name="query">
      {(field) => <field.Text aria-label="Search" />}
    </form.AppField>
  );
}

function HandleForm(): ReactElement {
  const form = useAppForm(schemaFormOptions(Search, { query: "" }));

  return (
    <form.AppField name="query">
      {(field) => (
        <field.Root>
          <field.Label>Handle</field.Label>
          <field.Text prefix="@" />
        </field.Root>
      )}
    </form.AppField>
  );
}

function renderNewPassword(field: FieldComponents): ReactElement {
  return (
    <field.Root>
      <field.Label>Password</field.Label>
      <field.Password autoComplete="new-password" />
    </field.Root>
  );
}

function PasswordForm(): ReactElement {
  return (
    <ValueForm schema={Required("Password is required")}>
      {renderNewPassword}
    </ValueForm>
  );
}

function passwordInput(): Locator {
  return page.getByLabelText("Password", { exact: true });
}

function announcements(): string[] {
  const region = page.getByRole("status").element();
  const texts: string[] = [];
  new MutationObserver(() => {
    texts.push(region.textContent);
  }).observe(region, {
    characterData: true,
    childList: true,
    subtree: true,
  });

  return texts;
}

function shown(text: string): Element[] {
  return page
    .getByText(text)
    .elements()
    .filter((element) => element.tagName !== "OUTPUT");
}

const nameInput = page.getByRole("textbox", { name: "Name" });

describe("field.Root", () => {
  it.for([
    { pixels: 32, size: "sm" },
    { pixels: 36, size: "md" },
    { pixels: 40, size: "lg" },
  ] as const)(
    "gives the control the height of a $size button",
    async ({ size, pixels }) => {
      expect.hasAssertions();

      await render(<NameForm size={size} />);

      expect(
        height(page.getByRole("textbox", { name: "Name" }).element())
      ).toBe(pixels);
      expect(height(page.getByRole("button", { name: "Save" }).element())).toBe(
        pixels
      );
    }
  );
});

describe("field.Label", () => {
  it("names the control, and focuses it when clicked", async () => {
    expect.hasAssertions();

    await render(<NameForm />);
    const input = page.getByRole("textbox", { name: "Name" });

    await page.getByText("Name").click();

    await expect.element(input).toHaveFocus();
  });

  it("still names the control when it is visually hidden", async () => {
    expect.hasAssertions();

    await render(<NameForm labelClassName="sr-only" />);

    await expect
      .element(page.getByRole("textbox", { name: "Name" }))
      .toBeVisible();
    expect(height(page.getByText("Name").element())).toBe(1);
  });
});

describe("field.Description", () => {
  it("describes the control, and gives way to the control's error while it shows", async () => {
    expect.hasAssertions();

    await render(<DescribedForm />);
    const input = page.getByRole("textbox", { name: "Name" });

    await expect
      .element(input)
      .toHaveAccessibleDescription("As others see it.");

    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(input).toHaveAccessibleDescription("Name is required");
    await expect
      .element(page.getByText("As others see it."))
      .not.toBeInTheDocument();

    await userEvent.keyboard("Ada");

    await expect
      .element(input)
      .toHaveAccessibleDescription("As others see it.");
  });
});

describe("field.Text", () => {
  it("is described by its error after a submit that fails, until it is valid again", async () => {
    expect.hasAssertions();

    await render(<NameForm />);

    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(nameInput).toHaveFocus();
    await expect.element(nameInput).toBeInvalid();
    await expect
      .element(nameInput)
      .toHaveAccessibleDescription("Name is required");
    // The focused input says its error; an alert would say it twice.
    expect(page.getByRole("alert").elements()).toStrictEqual([]);

    await userEvent.keyboard("Ada");

    await expect.element(nameInput).toBeValid();
    await expect.element(nameInput).toHaveAccessibleDescription("");
  });

  it("stays quiet about a field the user has not touched", async () => {
    expect.hasAssertions();

    await render(<NameForm />);
    const input = page.getByRole("textbox", { name: "Name" });

    await input.click();
    await userEvent.tab();

    await expect.element(input).toBeValid();
    await expect
      .element(page.getByText("Name is required"))
      .not.toBeInTheDocument();
  });
});

describe("field.Text, without a field.Root or with a prefix", () => {
  it("works without a field.Root, named by its aria-label", async () => {
    expect.hasAssertions();

    await render(<SearchForm />);
    const input = page.getByRole("textbox", { name: "Search" });

    await input.fill("forms");

    await expect.element(input).toHaveValue("forms");
  });

  it("shows its prefix before the text, outside the value and the name", async () => {
    expect.hasAssertions();

    await render(<HandleForm />);
    const input = page.getByRole("textbox", { name: "Handle" });

    await input.fill("ada");

    await expect.element(page.getByText("@", { exact: true })).toBeVisible();
    await expect.element(input).toHaveValue("ada");
    await expect.element(input).toHaveAccessibleName("Handle");
  });
});

const Note: ValueSchema = Schema.Struct({
  value: Schema.String.check(
    Schema.isMaxLength(5, { message: "Keep it to 5 characters" })
  ),
});

function renderNote(field: FieldComponents): ReactElement {
  return (
    <field.Root>
      <field.Label>Note</field.Label>
      <field.Textarea />
    </field.Root>
  );
}

function NoteForm(): ReactElement {
  return <ValueForm schema={Note}>{renderNote}</ValueForm>;
}

describe("field.Textarea", () => {
  it("takes lines of text, and is described by its error after a submit that fails", async () => {
    expect.hasAssertions();

    await render(<NoteForm />);
    const textarea = page.getByRole("textbox", { name: "Note" });

    await textarea.fill("Blue\nlarge");
    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(textarea).toHaveValue("Blue\nlarge");
    await expect.element(textarea).toHaveFocus();
    await expect.element(textarea).toBeInvalid();
    await expect
      .element(textarea)
      .toHaveAccessibleDescription("Keep it to 5 characters");

    await textarea.fill("Blue");

    await expect.element(textarea).toBeValid();
  });
});

// A check of a contract names its message by a key, with the values it shows; the form words it.
const ShortName: ValueSchema = Schema.Struct({
  value: Schema.String.check(
    Schema.isMaxLength(
      3,
      validationMessage("validation_display_name_too_long", { max: 3 })
    )
  ),
});

function renderName(field: FieldComponents): ReactElement {
  return (
    <field.Root>
      <field.Label>Name</field.Label>
      <field.Text />
    </field.Root>
  );
}

function ShortNameForm(): ReactElement {
  return <ValueForm schema={ShortName}>{renderName}</ValueForm>;
}

describe("the message of a contract check", () => {
  it("is worded in the current Language, with the values it carries", async () => {
    expect.hasAssertions();

    await render(<ShortNameForm />);

    await nameInput.fill("Adaline");
    await page.getByRole("button", { name: "Save" }).click();

    await expect
      .element(nameInput)
      .toHaveAccessibleDescription(
        "Display name must be 3 characters or fewer."
      );
  });
});

describe("field.Password", () => {
  it("hides the password until the toggle is pressed, and hides it again", async () => {
    expect.hasAssertions();

    await render(<PasswordForm />);
    const input = passwordInput();
    const toggle = page.getByRole("button", { name: "Show password" });

    await input.fill("secret");

    await expect.element(input).toHaveAttribute("type", "password");
    await expect.element(toggle).toHaveAttribute("aria-pressed", "false");

    await toggle.click();

    await expect.element(input).toHaveAttribute("type", "text");
    await expect.element(input).toHaveValue("secret");
    await expect.element(toggle).toHaveAttribute("aria-pressed", "true");

    await toggle.click();

    await expect.element(input).toHaveAttribute("type", "password");
    await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
  });

  it("goes from the input to the toggle with the keyboard", async () => {
    expect.hasAssertions();

    await render(<PasswordForm />);

    await passwordInput().click();
    await userEvent.tab();

    await expect
      .element(page.getByRole("button", { name: "Show password" }))
      .toHaveFocus();
  });

  it("is described by its error after a submit that fails, and takes the focus", async () => {
    expect.hasAssertions();

    await render(<PasswordForm />);
    const input = passwordInput();

    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(input).toHaveFocus();
    await expect.element(input).toBeInvalid();
    await expect
      .element(input)
      .toHaveAccessibleDescription("Password is required");
  });
});

describe("form.SubmitButton", () => {
  it("follows the field in the tab order, and submits with Enter", async () => {
    expect.hasAssertions();

    const submitted = recorder();
    await render(<NameForm onSubmit={submitted.record} />);

    await userEvent.tab();
    await userEvent.keyboard("Ada");
    await userEvent.tab();
    await expect
      .element(page.getByRole("button", { name: "Save" }))
      .toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await submitted.called;
    expect(submitted.calls).toHaveLength(1);
  });

  it("submits with Ctrl+Enter from a field", async () => {
    expect.hasAssertions();

    const submitted = recorder();
    await render(<NameForm onSubmit={submitted.record} />);

    await userEvent.tab();
    await userEvent.keyboard("Ada");
    await userEvent.keyboard("{Control>}{Enter}{/Control}");

    await submitted.called;
    expect(submitted.calls).toHaveLength(1);
  });

  it("keeps the focus and ignores every way to submit while the form submits", async () => {
    expect.hasAssertions();

    const response: PromiseWithResolvers<void> = Promise.withResolvers();

    let submissions = 0;

    const onSubmit = async (): Promise<void> => {
      submissions += 1;
      await response.promise;
    };

    await render(<NameForm onSubmit={onSubmit} />);
    const input = page.getByRole("textbox", { name: "Name" });
    const save = page.getByRole("button", { name: "Save" });

    await input.fill("Ada");
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    // A disabled button would lose the focus to the page; this one says it is unavailable and keeps it.
    await expect.element(save).toHaveAttribute("aria-disabled", "true");
    await expect.element(save).toHaveFocus();
    await expect.element(save).toHaveStyle({ opacity: "0.5" });

    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    await save.click({ force: true });
    await input.click();
    await userEvent.keyboard("{Enter}");
    expect(submissions).toBe(1);

    response.resolve();
    await expect.element(save).not.toHaveAttribute("aria-disabled");
    await expect.element(save).toHaveStyle({ opacity: "1" });
  });
});

describe("form.SubmitButton, while the form is invalid", () => {
  it("stays available while the form is invalid, so a submit can say why", async () => {
    expect.hasAssertions();

    await render(<NameForm />);
    const save = page.getByRole("button", { name: "Save" });

    await save.click();
    await expect.element(page.getByText("Name is required")).toBeVisible();

    await expect.element(save).not.toHaveAttribute("aria-disabled");
  });
});

describe("form.Root, its submit and focus", () => {
  it.each([
    ["Command", "Meta"],
    ["Control", "Control"],
  ])("submits with %s+Enter from a field", async (_name, modifier) => {
    expect.hasAssertions();

    const submitted = recorder();
    await render(<NameForm onSubmit={submitted.record} />);

    await userEvent.tab();
    await userEvent.keyboard(`Ada{${modifier}>}{Enter}{/${modifier}}`);

    await submitted.called;
    expect(submitted.calls).toHaveLength(1);
  });

  it("says the error of the focused field when Enter is pressed in it", async () => {
    expect.hasAssertions();

    await render(<NameForm />);
    const input = page.getByRole("textbox", { name: "Name" });

    await input.click();
    await userEvent.keyboard("{Enter}");

    // The focus has nowhere to move, so the live region says what the field's description would.
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent("Name is required");
    await expect.element(input).toHaveFocus();

    await userEvent.keyboard("A");
    await expect.element(page.getByRole("status")).toHaveTextContent("");
  });

  it("moves the focus to the invalid field when the submit comes from elsewhere", async () => {
    expect.hasAssertions();

    await render(<NameForm />);

    await page.getByRole("button", { name: "Save" }).click();

    await expect
      .element(page.getByRole("textbox", { name: "Name" }))
      .toHaveFocus();
    // The field describes itself on focus: saying it again would repeat it.
    await expect.element(page.getByRole("status")).toHaveTextContent("");
  });
});

describe("form.Root, a submit that failed", () => {
  it("shows and says why a submit failed, and leaves the focus where it is", async () => {
    expect.hasAssertions();

    const onSubmit = rejecting(
      new SubmitFailedError("Could not save. Try again.")
    );

    await render(<NameForm onSubmit={onSubmit} />);
    const save = page.getByRole("button", { name: "Save" });

    await page.getByRole("textbox", { name: "Name" }).fill("Ada");
    await save.click();

    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent("Could not save. Try again.");
    await expect
      .element(page.getByText("Could not save. Try again.").first())
      .toBeVisible();
    await expect.element(save).toHaveFocus();
  });
});

function PlacedErrorsForm({
  onSubmit,
}: Readonly<{ onSubmit: () => Promise<void> }>): ReactElement {
  return (
    <ValueForm
      schema={Required("Name is required")}
      onSubmit={onSubmit}
      inDialogFooter
    >
      {renderName}
    </ValueForm>
  );
}

describe("form.DialogFooter, a dialog's footer", () => {
  it("shows why a submit failed above the footer, and only there", async () => {
    expect.hasAssertions();

    const onSubmit = rejecting(
      new SubmitFailedError("Could not save. Try again.")
    );

    await render(<PlacedErrorsForm onSubmit={onSubmit} />);
    const save = page.getByRole("button", { name: "Save" });

    await page.getByRole("textbox", { name: "Name" }).fill("Ada");
    await save.click();

    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent("Could not save. Try again.");

    const visible = page
      .getByText("Could not save. Try again.")
      .elements()
      .filter((element) => element.tagName !== "OUTPUT");

    expect(visible).toHaveLength(1);
    expect(
      visible[0]?.compareDocumentPosition(save.element()) ??
        Node.DOCUMENT_POSITION_PRECEDING
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

const emailTaken = (): (() => Promise<void>) =>
  rejecting(new FieldRefusedError("email", "This email is already used."));

async function fillRefusedAccount(
  props: Readonly<{ onChange?: () => void }> = {}
): Promise<Locator> {
  await render(<AccountForm {...props} onSubmit={emailTaken()} />);
  const email = page.getByRole("textbox", { name: "Email" });

  await email.fill("taken@example.com");
  await page.getByLabelText("Password", { exact: true }).fill("long enough");

  return email;
}

async function expectRefusalClearedByEdit(email: Locator): Promise<void> {
  await expect.element(email).toHaveAttribute("aria-invalid", "true");
  await expect
    .element(email)
    .toHaveAccessibleDescription("This email is already used.");

  await userEvent.keyboard("s");

  await expect.element(email).not.toHaveAttribute("aria-invalid", "true");
  expect(shown("This email is already used.")).toStrictEqual([]);
}

describe("form.Root, a refusal of one field", () => {
  it("shows a refusal of one field on that field, focuses it, and clears it on an edit", async () => {
    expect.hasAssertions();

    const onSubmit = rejecting(
      new FieldRefusedError("name", "This name is taken.")
    );

    await render(<NameForm onSubmit={onSubmit} />);
    const input = page.getByRole("textbox", { name: "Name" });

    await input.fill("Ada");
    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(input).toHaveFocus();
    await expect.element(input).toHaveAttribute("aria-invalid", "true");
    await expect
      .element(input)
      .toHaveAccessibleDescription("This name is taken.");

    await userEvent.keyboard("s");

    await expect.element(input).not.toHaveAttribute("aria-invalid", "true");
    expect(shown("This name is taken.")).toStrictEqual([]);
  });

  it("keeps a refusal on its field when the submit came from another field", async () => {
    expect.hasAssertions();

    const email = await fillRefusedAccount();
    await userEvent.keyboard("{Enter}");

    await expect.element(email).toHaveFocus();
    await expectRefusalClearedByEdit(email);
  });
});

describe("form.Root, a refusal and its edits", () => {
  it("clears a refusal on an edit in a form with listeners of its own", async () => {
    expect.hasAssertions();

    const changes = recorder();
    const email = await fillRefusedAccount({ onChange: changes.record });
    await page.getByRole("button", { name: "Save" }).click();

    await expectRefusalClearedByEdit(email);
    expect(changes.calls.length).toBeGreaterThan(0);
  });

  it("says the refusal of the field Enter was pressed in", async () => {
    expect.hasAssertions();

    const onSubmit = rejecting(
      new FieldRefusedError("name", "This name is taken.")
    );

    await render(<NameForm onSubmit={onSubmit} />);
    const input = page.getByRole("textbox", { name: "Name" });

    await input.fill("Ada");
    await userEvent.keyboard("{Enter}");

    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent("This name is taken.");
    await expect.element(input).toHaveFocus();
  });
});

describe("form.Root, an issue of the form itself", () => {
  it("shows an issue of the form itself, and says it at each submit", async () => {
    expect.hasAssertions();

    const submitted = recorder();
    await render(<PasswordsForm onSubmit={submitted.record} />);
    const save = page.getByRole("button", { name: "Save" });
    const said = announcements();

    await page.getByRole("textbox", { name: "Password" }).fill("secret");
    await save.click();
    await expect.poll(() => said).toEqual(["Passwords must match"]);
    await save.click();
    await expect
      .poll(() => said)
      .toEqual(["Passwords must match", "", "Passwords must match"]);

    expect(shown("Passwords must match")).toHaveLength(1);
    // Not an alert: it comes and goes while the user types the confirmation.
    expect(page.getByRole("alert").elements()).toStrictEqual([]);
    expect(submitted.calls).toStrictEqual([]);
  });

  it("does not say an error again when the form is reset to the values it was about", async () => {
    expect.hasAssertions();

    // The default values are invalid, and a reset brings back those very values.
    await render(<PasswordsForm password="secret" />);
    const password = page.getByRole("textbox", { name: "Password" });
    const said = announcements();

    await userEvent.type(password, "{Enter}");
    await expect.poll(() => said).toEqual(["Passwords must match"]);
    await userEvent.keyboard("!");
    await page.getByRole("button", { name: "Clear" }).click();

    await expect.element(password).toHaveValue("secret");
    expect(said).toStrictEqual(["Passwords must match", ""]);
  });
});

describe("form.Root, after the request", () => {
  it("says nothing after a success, even when the form became invalid during the request", async () => {
    expect.hasAssertions();

    const response: PromiseWithResolvers<void> = Promise.withResolvers();
    await render(
      <PasswordsForm
        onSubmit={async () => {
          await response.promise;
        }}
      />
    );
    const said = announcements();

    await page.getByRole("button", { name: "Save" }).click();
    await page.getByRole("textbox", { name: "Password" }).fill("a");
    response.resolve();

    await expect
      .element(page.getByRole("button", { name: "Save" }))
      .not.toHaveAttribute("aria-disabled");
    expect(said).toStrictEqual([]);
    await expect
      .element(page.getByRole("textbox", { name: "Password" }))
      .toHaveFocus();
  });

  it("drops the message of a SubmitFailedError on the next edit", async () => {
    expect.hasAssertions();

    await render(
      <PasswordsForm
        onSubmit={rejecting(new SubmitFailedError("Could not save"))}
      />
    );

    await page.getByRole("button", { name: "Save" }).click();
    await expect.poll(() => shown("Could not save")).toHaveLength(1);

    await page.getByRole("textbox", { name: "Password" }).fill("s");
    await expect
      .poll(() => page.getByText("Could not save").elements())
      .toEqual([]);
  });
});

describe("form.Root, a bug in onSubmit", () => {
  it("reports any other error thrown by onSubmit", async () => {
    expect.hasAssertions();

    // `reportError` dispatches an `error` event on the window; the capture listener takes it before the runner's.
    const reported = Promise.withResolvers<unknown>();

    const listener = (event: ErrorEvent): void => {
      event.stopImmediatePropagation();
      event.preventDefault();
      reported.resolve(event.error);
    };

    window.addEventListener("error", listener, { capture: true });
    onTestFinished(() => {
      window.removeEventListener("error", listener, { capture: true });
    });
    const bug = new TypeError("bug");
    await render(<PasswordsForm onSubmit={rejecting(bug)} />);

    await page.getByRole("button", { name: "Save" }).click();

    await expect(reported.promise).resolves.toBe(bug);
    expect(page.getByText("bug").elements()).toStrictEqual([]);
  });
});

describe("field.Date", () => {
  const dueDate = (): Locator =>
    page.getByRole("textbox", { name: "Due date" });

  it("submits the day picked in its calendar as YYYY-MM-DD", async () => {
    expect.hasAssertions();

    const due = recorder<[string]>();
    await render(<DateForm initial="2026-10-16" onSubmit={due.record} />);

    await expect.element(dueDate()).toHaveValue("10/16/2026");
    await page.getByRole("button", { name: "Choose a date" }).click();
    await page
      .getByRole("gridcell", { name: "Tuesday, October 20, 2026" })
      .click();
    await page.getByRole("button", { name: "Save" }).click();

    await due.called;
    expect(due.calls).toStrictEqual([["2026-10-20"]]);
  });

  it("submits a typed date as YYYY-MM-DD", async () => {
    expect.hasAssertions();

    const due = recorder<[string]>();
    await render(<DateForm onSubmit={due.record} />);

    await dueDate().fill("12/25/2026");
    await page.getByRole("button", { name: "Save" }).click();

    await due.called;
    expect(due.calls).toStrictEqual([["2026-12-25"]]);
  });

  it("refuses text that is not a date, says why, and submits once it is one", async () => {
    expect.hasAssertions();

    const due = recorder<[string]>();
    await render(<DateForm initial="2026-10-16" onSubmit={due.record} />);

    await dueDate().fill("32/13/2026");
    // Leaving the field shows why, before the submit.
    await userEvent.tab();
    await expect
      .element(dueDate())
      .toHaveAccessibleDescription("Enter a valid date.");
    await page.getByRole("button", { name: "Save" }).click();

    await expect.element(dueDate()).toHaveFocus();
    expect(due.calls).toStrictEqual([]);

    await dueDate().fill("10/20/2026");
    // An edit drops the error, so the Save button stays where the pointer finds it.
    await expect.element(dueDate()).not.toHaveAccessibleDescription();
    await page.getByRole("button", { name: "Save" }).click();

    await due.called;
    expect(due.calls).toStrictEqual([["2026-10-20"]]);
  });

  it("submits an empty string once the date is cleared", async () => {
    expect.hasAssertions();

    const due = recorder<[string]>();
    await render(<DateForm initial="2026-10-16" onSubmit={due.record} />);

    await page.getByRole("button", { name: "Clear the date" }).click();
    await page.getByRole("button", { name: "Save" }).click();

    await due.called;
    expect(due.calls).toStrictEqual([[""]]);
  });
});
