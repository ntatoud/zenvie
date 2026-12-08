import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
} from "@ui-sdk/react/file-input";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";

import { buttonVariants } from "@zenvie/ui/button";

function FileUpload({
  className,
  ...props
}: Omit<ComponentProps<typeof FileInput>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <FileInput className={cn("flex flex-col gap-3", className)} {...props} />
  );
}

function FileUploadDropzone({
  className,
  ...props
}: Omit<ComponentProps<typeof FileInputDropzone>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <FileInputDropzone
      className={cn(
        "border-border text-muted-foreground has-focus-visible:border-ring data-drag-accept:border-primary data-drag-accept:bg-primary/5 data-drag-reject:border-destructive data-drag-reject:bg-destructive/5 flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-4 text-center text-sm transition-[background-color,border-color] duration-150 data-disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

function FileUploadTrigger({
  className,
  size = "sm",
  variant = "outline",
  ...props
}: Omit<ComponentProps<typeof FileInputTrigger>, "className"> &
  VariantProps<typeof buttonVariants> & {
    className?: string | undefined;
  }) {
  return (
    <FileInputTrigger
      className={buttonVariants({ className, size, variant })}
      {...props}
    />
  );
}

export { FileUpload, FileUploadDropzone, FileUploadTrigger };
