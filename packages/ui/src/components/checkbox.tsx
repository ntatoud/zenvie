import { RiCheckLine, RiSubtractLine } from "@remixicon/react";
import {
  Checkbox as CheckboxPrimitive,
  CheckboxGroup as CheckboxGroupPrimitive,
  CheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

function indicatorIcon(indeterminate: boolean): ReactElement {
  if (indeterminate) {
    return <RiSubtractLine aria-hidden="true" data-icon="dash" />;
  }

  return <RiCheckLine aria-hidden="true" data-icon="check" />;
}

function Checkbox({
  className,
  ...props
}: Omit<ComponentProps<typeof CheckboxPrimitive>, "className" | "children"> & {
  className?: string | undefined;
}): ReactElement {
  return (
    <CheckboxPrimitive
      className={cn(
        "peer bg-input/90 focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary group-has-[:focus-visible]/field-label:data-indeterminate:border-primary dark:data-checked:bg-primary dark:data-indeterminate:bg-primary relative flex size-4 shrink-0 items-center justify-center rounded-[5px] border border-transparent transition-shadow outline-none group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-checked:not-data-indeterminate:border-transparent after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-3 aria-invalid:ring-3 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <CheckboxIndicator className="grid place-content-center text-current transition-none [&>svg]:size-3.5">
        {(state) => indicatorIcon(state.indeterminate)}
      </CheckboxIndicator>
    </CheckboxPrimitive>
  );
}

function CheckboxGroup({
  className,
  ...props
}: Omit<ComponentProps<typeof CheckboxGroupPrimitive>, "className"> & {
  className?: string | undefined;
}): ReactElement {
  return (
    <CheckboxGroupPrimitive
      className={cn("flex flex-col gap-3", className)}
      {...props}
    />
  );
}

export { Checkbox, CheckboxGroup };
