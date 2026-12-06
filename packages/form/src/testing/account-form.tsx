import { Schema } from "effect";
import type { ReactElement } from "react";

import { schemaFormOptions } from "#/schema-form-options.ts";
import { useAppForm } from "#/use-app-form.ts";
import type { FieldComponents } from "#/use-app-form.ts";

const Account = Schema.Struct({
  email: Schema.String.check(
    Schema.isNonEmpty({ message: "Email is required" })
  ),
  password: Schema.String.check(
    Schema.isNonEmpty({ message: "Password is required" })
  ),
});

function renderEmail(field: FieldComponents): ReactElement {
  return (
    <field.Root>
      <field.Label>Email</field.Label>
      <field.Text type="email" />
    </field.Root>
  );
}

function renderPassword(field: FieldComponents): ReactElement {
  return (
    <field.Root>
      <field.Label>Password</field.Label>
      <field.Password autoComplete="new-password" />
    </field.Root>
  );
}

/** Two fields, so a submit from one can be refused on the other, as Sign-up refuses an email already used. */
function ignore(): void {
  // Listens to nothing: the tests that leave out `onChange` check the form, not its listeners.
}

export function AccountForm({
  onChange = ignore,
  onSubmit,
}: Readonly<{
  onChange?: () => void;
  onSubmit: () => Promise<void>;
}>): ReactElement {
  const form = useAppForm({
    ...schemaFormOptions(Account, { email: "", password: "" }),
    listeners: { onChange },
    onSubmit,
  });

  return (
    <form.AppForm>
      <form.Root className="flex w-80 flex-col gap-2 p-4">
        <form.AppField name="email">{renderEmail}</form.AppField>
        <form.AppField name="password">{renderPassword}</form.AppField>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.Root>
    </form.AppForm>
  );
}
