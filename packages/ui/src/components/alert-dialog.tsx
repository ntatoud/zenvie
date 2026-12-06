"use client";

import {
  createAlertDialogController,
  createConfirm,
  AlertDialogBackdrop as AlertDialogBackdropPrimitive,
  AlertDialogClose,
  AlertDialogContent as AlertDialogContentPrimitive,
  AlertDialogDescription as AlertDialogDescriptionPrimitive,
  AlertDialogTitle as AlertDialogTitlePrimitive,
} from "@ui-sdk/react/alert-dialog";
import type { DialogContentState } from "@ui-sdk/react/dialog";
import { cn } from "cn";
import { useState } from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { Button } from "@zenvie/ui/button";

function AlertDialogContent<Payload = unknown>({
  className,
  size = "default",
  ...props
}: Omit<
  ComponentProps<typeof AlertDialogContentPrimitive>,
  "className" | "children"
> & {
  className?: string | undefined;
  children?: ReactNode | ((state: DialogContentState<Payload>) => ReactNode);
  size?: "default" | "sm";
}): ReactElement {
  return (
    <>
      <AlertDialogBackdropPrimitive className="fixed inset-0 isolate z-50 bg-black/30 transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-sm" />
      <AlertDialogContentPrimitive<Payload>
        data-size={size}
        className={cn(
          "group/alert-dialog-content bg-popover text-popover-foreground ring-foreground/5 dark:ring-foreground/10 fixed top-1/2 left-1/2 z-50 m-0 grid w-full -translate-x-1/2 -translate-y-1/2 gap-6 rounded-4xl border-0 p-6 shadow-xl ring-1 transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:opacity-0 data-[size=default]:max-w-xs data-[size=sm]:max-w-xs motion-safe:data-ending-style:scale-95 motion-safe:data-starting-style:scale-95 data-[size=default]:sm:max-w-md",
          className
        )}
        {...props}
      />
    </>
  );
}

function AlertDialogHeader({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn(
        "grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center has-data-[slot=alert-dialog-media]:grid-rows-[auto_auto_1fr] has-data-[slot=alert-dialog-media]:gap-x-6 sm:group-data-[size=default]/alert-dialog-content:place-items-start sm:group-data-[size=default]/alert-dialog-content:text-left sm:group-data-[size=default]/alert-dialog-content:has-data-[slot=alert-dialog-media]:grid-rows-[auto_1fr]",
        className
      )}
      {...props}
    />
  );
}

function AlertDialogFooter({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    />
  );
}

function AlertDialogMedia({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="alert-dialog-media"
      className={cn(
        "bg-muted mb-2 inline-flex size-16 items-center justify-center rounded-full sm:group-data-[size=default]/alert-dialog-content:row-span-2 *:[svg:not([class*='size-'])]:size-8",
        className
      )}
      {...props}
    />
  );
}

function AlertDialogTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof AlertDialogTitlePrimitive>, "className"> & {
  className?: string | undefined;
}): ReactElement {
  return (
    <AlertDialogTitlePrimitive
      className={cn(
        "font-heading text-lg font-medium sm:group-data-[size=default]/alert-dialog-content:group-has-data-[slot=alert-dialog-media]/alert-dialog-content:col-start-2",
        className
      )}
      {...props}
    />
  );
}

function AlertDialogDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof AlertDialogDescriptionPrimitive>, "className"> & {
  className?: string | undefined;
}): ReactElement {
  return (
    <AlertDialogDescriptionPrimitive
      className={cn(
        "text-muted-foreground *:[a]:hover:text-foreground text-sm text-balance md:text-pretty *:[a]:underline *:[a]:underline-offset-3",
        className
      )}
      {...props}
    />
  );
}

/** Not a Close part: the caller decides when the dialog closes, such as once a request has succeeded. */
function AlertDialogAction({
  ...props
}: ComponentProps<typeof Button>): ReactElement {
  return <Button data-slot="alert-dialog-action" {...props} />;
}

/** The Close part that answers yes to a `useConfirm` question: its `value` is `confirm`. */
function AlertDialogConfirm({
  variant = "default",
  size = "default",
  ...props
}: Omit<
  ComponentProps<typeof AlertDialogClose>,
  "className" | "render" | "value"
> &
  Pick<ComponentProps<typeof Button>, "variant" | "size">): ReactElement {
  return (
    <AlertDialogClose
      render={<Button variant={variant} size={size} />}
      value="confirm"
      {...props}
    />
  );
}

function AlertDialogCancel({
  variant = "outline",
  size = "default",
  ...props
}: Omit<ComponentProps<typeof AlertDialogClose>, "className" | "render"> &
  Pick<ComponentProps<typeof Button>, "variant" | "size">): ReactElement {
  return (
    <AlertDialogClose
      render={<Button variant={variant} size={size} />}
      {...props}
    />
  );
}

export {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogConfirm,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
};

/** The controller of an alert dialog its component creates once: open it from a menu item or any code (ui-sdk controllers). */
function useAlertDialogController(): AlertDialogController {
  return useState(createAlertDialogController)[0];
}

/** What `useAlertDialogController` gives: pass it to `AlertDialog` and call its `open()`. */
type AlertDialogController = ReturnType<typeof createAlertDialogController>;

/**
 * A question its component creates once: `await confirm(payload)` opens the alert dialog given `confirm.controller`,
 * and resolves `true` when its `AlertDialogConfirm` closes it, `false` on Cancel or Escape.
 */
function useConfirm<Payload>(): Confirm<Payload> {
  return useState(() => createConfirm<Payload>())[0];
}

type Confirm<Payload> = ReturnType<typeof createConfirm<Payload>>;

export { useAlertDialogController, useConfirm };

export type { AlertDialogController, Confirm };

export { AlertDialog, AlertDialogTrigger } from "@ui-sdk/react/alert-dialog";
