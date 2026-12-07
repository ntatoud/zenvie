import { cn } from "cn";
import type { ComponentProps } from "react";

import { fieldErrorClassName } from "@zenvie/ui/field";

import { textsOf } from "#/messages.ts";
import type { Message } from "#/messages.ts";
import { textSize } from "#/size.ts";
import type { useFieldControl } from "#/use-field-control.ts";

type Control = Pick<
  ReturnType<typeof useFieldControl>,
  "errorId" | "invalid" | "size" | "errors"
>;

/** One message as text, several as a list, in the current Language; the same message twice is said once. */
export function ErrorMessages({
  errors,
}: Readonly<{ errors: readonly (Message | undefined)[] }>) {
  const messages = textsOf(errors);

  if (messages.length === 1) {
    return messages[0];
  }

  return (
    <ul className="ml-4 flex list-disc flex-col gap-1">
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  );
}

/**
 * Not an alert, and not a `FieldError`: the control describes itself with the error, and `form.Root` says it when the
 * focus does not move. The live region of a `FieldError` would say it a second time.
 */
export function ErrorText({
  className,
  children,
  id,
}: Pick<ComponentProps<"div">, "className" | "children" | "id">) {
  return (
    <div id={id} className={cn(fieldErrorClassName, className)}>
      {children}
    </div>
  );
}

export function FieldControlError({ control }: Readonly<{ control: Control }>) {
  const { errorId, invalid, size, errors } = control;

  if (!invalid) {
    return null;
  }

  return (
    <ErrorText id={errorId} className={textSize[size]}>
      <ErrorMessages errors={errors} />
    </ErrorText>
  );
}
