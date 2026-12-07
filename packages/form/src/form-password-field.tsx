import { RiEyeLine, RiEyeOffLine } from "@remixicon/react";
import type { ComponentProps } from "react";

import { m } from "@zenvie/i18n/messages";
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@zenvie/ui/password-input";

import { FieldControlError } from "#/field-control-error.tsx";
import { useFieldControl } from "#/use-field-control.ts";

function visibilityIcon(state: { readonly visible: boolean }) {
  if (state.visible) {
    return <RiEyeOffLine aria-hidden="true" />;
  }

  return <RiEyeLine aria-hidden="true" />;
}

/** The toggle keeps its name, "Show password", and says whether the password shows by being pressed. */
export function FormPasswordField({
  autoComplete,
}: Required<Pick<ComponentProps<typeof PasswordInput>, "autoComplete">>) {
  const control = useFieldControl();
  const { field, id, size, invalid, describedBy } = control;

  return (
    <>
      <PasswordInput
        size={size}
        name={field.name}
        value={field.state.value}
        onValueChange={control.change}
        autoComplete={autoComplete}
      >
        <PasswordInputControl
          id={id}
          onBlur={field.handleBlur}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        />
        <PasswordInputToggle aria-label={m.form_show_password()}>
          {visibilityIcon}
        </PasswordInputToggle>
      </PasswordInput>
      <FieldControlError control={control} />
    </>
  );
}
