import { useLayoutEffect } from "react";
import type { ComponentProps } from "react";

import { FieldDescription } from "@zenvie/ui/field";

import { useRequiredFieldLayout } from "#/form-field.tsx";

export function FormDescription({
  children,
  className,
}: Pick<ComponentProps<typeof FieldDescription>, "children" | "className">) {
  const { descriptionId, invalid, setHasDescription } =
    useRequiredFieldLayout("field.Description");

  useLayoutEffect(() => {
    setHasDescription(true);

    return () => {
      setHasDescription(false);
    };
  }, [setHasDescription]);

  if (invalid) {
    return null;
  }

  return (
    <FieldDescription id={descriptionId} className={className}>
      {children}
    </FieldDescription>
  );
}
