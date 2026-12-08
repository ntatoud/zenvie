import { useSelector } from "@tanstack/react-form";
import { use, useId } from "react";
import type { ComponentProps } from "react";

import { Button } from "@zenvie/ui/button";

import { useFormContext } from "#/context.ts";
import type { Size } from "#/size.ts";
import { SubmitBlocked } from "#/submit-blocked.ts";

const buttonSize = {
  lg: "lg",
  md: "default",
  sm: "sm",
} as const satisfies Record<Size, string>;

/** Stays enabled while the form is invalid: a disabled button is skipped by the keyboard and explains nothing. */
export function FormSubmitButton({
  size = "md",
  className,
  children,
  form: formId,
  variant,
}: { size?: Size } & Pick<
  ComponentProps<typeof Button>,
  "children" | "className" | "form" | "variant"
>) {
  const form = useFormContext();
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const blocked = use(SubmitBlocked);
  const reasonId = useId();

  return (
    <>
      {blocked === null ? null : (
        <p id={reasonId} className="text-muted-foreground text-sm">
          {blocked}
        </p>
      )}
      <Button
        form={formId}
        className={className}
        type="submit"
        size={buttonSize[size]}
        variant={variant}
        disabled={isSubmitting || blocked !== null}
        aria-describedby={blocked === null ? undefined : reasonId}
        focusableWhenDisabled
      >
        {children}
      </Button>
    </>
  );
}
