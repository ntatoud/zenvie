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
        "bg-input/50 data-dragging:border-ring data-dragging:ring-ring/30 data-drag-reject:border-destructive data-drag-reject:ring-destructive/20 flex items-center gap-4 rounded-3xl border border-transparent p-3 transition-[background-color,border-color,box-shadow] duration-150 data-disabled:opacity-50 data-dragging:ring-3",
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

export type { FileInputValueChangeDetails } from "@ui-sdk/react/file-input";

export { FileUpload, FileUploadDropzone, FileUploadTrigger };
