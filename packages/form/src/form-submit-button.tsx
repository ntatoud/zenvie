import { useSelector } from "@tanstack/react-form";
import { cn } from "cn";
import type { ComponentProps } from "react";

import { Button } from "@zenvie/ui/button";

import { useFormContext } from "#/context.ts";
import type { Size } from "#/size.ts";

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

  return (
    <Button
      form={formId}
      className={cn(
        "aria-disabled:pointer-events-none aria-disabled:opacity-50",
        className
      )}
      type="submit"
      size={buttonSize[size]}
      variant={variant}
      disabled={isSubmitting}
      focusableWhenDisabled
    >
      {children}
    </Button>
  );
}
