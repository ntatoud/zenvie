import { Input as InputPrimitive } from "@ui-sdk/react/input";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";

const inputVariants = cva(
  "file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 bg-input/50 w-full min-w-0 rounded-3xl border border-transparent px-3 py-1 transition-[color,box-shadow,background-color] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:ring-3 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3",
  {
    defaultVariants: { size: "md" },
    variants: {
      size: {
        lg: "h-10 text-sm pointer-coarse:text-base",
        md: "h-9 text-sm pointer-coarse:text-base",
        sm: "h-8 text-sm pointer-coarse:text-base",
      },
    },
  }
);

/** @systomic-allow className layout */
function Input({
  className,
  type,
  size = "md",
  ...props
}: Omit<ComponentProps<typeof InputPrimitive>, "size" | "className"> & {
  size?: NonNullable<VariantProps<typeof inputVariants>["size"]>;
  className?: string | undefined;
}) {
  return (
    <InputPrimitive
      type={type}
      className={cn(inputVariants({ className, size }))}
      {...props}
    />
  );
}

export { Input, inputVariants };
