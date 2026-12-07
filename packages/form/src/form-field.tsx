import { useSelector } from "@tanstack/react-form";
import { cn } from "cn";
import { createContext, use, useId, useState } from "react";
import type { ComponentProps } from "react";

import { Field } from "@zenvie/ui/field";

import { useFieldContext } from "#/context.ts";
import type { Size } from "#/size.ts";

interface FieldLayout {
  id: string;
  invalid: boolean;
  size: Size;
  descriptionId: string;
  hasDescription: boolean;
  setHasDescription: (has: boolean) => void;
}

const FieldLayoutContext = createContext<FieldLayout | null>(null);

export function useFormFieldLayout() {
  return use(FieldLayoutContext);
}

/** The layout of the `field.Root` around a part that has no meaning outside it, such as its label. */
export function useRequiredFieldLayout(part: string) {
  const layout = use(FieldLayoutContext);

  if (layout === null) {
    throw new Error(`${part} must be rendered in a field.Root`);
  }

  return layout;
}

export function FormField({
  size = "md",
  className,
  children,
}: { size?: Size } & Pick<
  ComponentProps<typeof Field>,
  "className" | "children"
>) {
  const field = useFieldContext();

  const invalid = useSelector(
    field.store,
    (state) => state.meta.isTouched && !state.meta.isValid
  );

  const id = useId();
  const [hasDescription, setHasDescription] = useState(false);

  const layout = {
    descriptionId: `${id}-description`,
    hasDescription,
    id,
    invalid,
    setHasDescription,
    size,
  };

  return (
    <FieldLayoutContext value={layout}>
      <Field
        role={undefined}
        name={field.name}
        invalid={invalid}
        className={cn("gap-2", className)}
      >
        {children}
      </Field>
    </FieldLayoutContext>
  );
}
