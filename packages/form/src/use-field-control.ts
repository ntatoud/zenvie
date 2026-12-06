import { useSelector } from "@tanstack/react-form";
import { useId } from "react";

import { useFieldContext } from "#/context.ts";
import { useFormFieldLayout } from "#/form-field.tsx";
import { toMessage } from "#/messages.ts";
import type { Message } from "#/messages.ts";
import type { Size } from "#/size.ts";

function describedByOf(ids: readonly (string | false)[]): string | undefined {
  const shown = ids.filter((id) => id !== false);

  if (shown.length === 0) {
    return undefined;
  }

  return shown.join(" ");
}

interface FieldControl<Value> {
  readonly change: (value: Value) => void;
  readonly describedBy: string | undefined;
  readonly errorId: string;
  readonly errors: readonly (Message | undefined)[];
  readonly field: ReturnType<typeof useFieldContext<Value>>;
  readonly id: string;
  readonly invalid: boolean;
  readonly size: Size;
}

/**
 * What a field component wires to its control: the field of its `form.AppField`, the id and size of its `field.Root`
 * (its own id and `md` on its own), and its errors, shown once the field is touched; a submit touches every field.
 * `describedBy` names its `field.Description`, or its errors while they show, which take the description's place.
 */
export function useFieldControl<Value = string>(): FieldControl<Value> {
  const field = useFieldContext<Value>();
  const meta = useSelector(field.store, (state) => state.meta);
  const ownId = useId();
  const layout = useFormFieldLayout();
  const id = layout?.id ?? ownId;
  const size = layout?.size ?? "md";
  const errorId = `${id}-error`;
  const invalid = meta.isTouched && !meta.isValid;

  // The refusal `form.Root` set holds until the user edits the field.
  function change(value: Value): void {
    if (field.state.meta.errorMap.onServer !== undefined) {
      field.setErrorMap({ onServer: undefined });
    }

    field.handleChange(value);
  }

  return {
    change,
    describedBy: describedByOf([
      layout?.hasDescription === true && !invalid && layout.descriptionId,
      invalid && errorId,
    ]),
    errorId,
    errors: meta.errors.map(toMessage),
    field,
    id,
    invalid,
    size,
  };
}
