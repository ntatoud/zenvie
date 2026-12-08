"use client";

import {
  createDialogController,
  DialogBackdrop as DialogBackdropPrimitive,
  DialogClose,
  DialogContent as DialogContentPrimitive,
  DialogDescription as DialogDescriptionPrimitive,
  DialogTitle as DialogTitlePrimitive,
} from "@ui-sdk/react/dialog";
import type { DialogContentState } from "@ui-sdk/react/dialog";
import { cn } from "cn";
import { useState } from "react";
import type { ComponentProps, PointerEventHandler, ReactNode } from "react";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";

import { DialogCloseButton } from "#/lib/dialog-close-button.tsx";

function DialogContent<Payload = unknown>({
  className,
  children,
  onBackdropPointerDown,
  showCloseButton = true,
  ...props
}: Omit<
  ComponentProps<typeof DialogContentPrimitive>,
  "className" | "children" | "render"
> & {
  className?: string | undefined;
  children?: ReactNode | ((state: DialogContentState<Payload>) => ReactNode);
  onBackdropPointerDown?: PointerEventHandler<HTMLDivElement> | undefined;
  showCloseButton?: boolean;
}) {
  return (
    <>
      <DialogBackdropPrimitive
        className="fixed inset-0 isolate z-50 bg-black/30 transition-opacity duration-150 ease-out data-closed:pointer-events-none data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-sm"
        onPointerDown={onBackdropPointerDown}
      />
      <DialogContentPrimitive<Payload>
        className={cn(
          "bg-popover text-popover-foreground ring-foreground/5 dark:ring-foreground/10 fixed top-1/2 left-1/2 z-50 m-0 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-6 rounded-4xl border-0 p-6 text-sm shadow-xl ring-1 transition-[opacity,scale] duration-150 ease-out outline-none data-closed:pointer-events-none data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:opacity-0 motion-safe:data-ending-style:scale-95 motion-safe:data-starting-style:scale-95 sm:max-w-md",
          className
        )}
        render={({ children: resolved, ...content }) => (
          <div {...content}>
            {resolved}
            {showCloseButton && <DialogCloseButton />}
          </div>
        )}
        {...props}
      >
        {children}
      </DialogContentPrimitive>
    </>
  );
}

function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-1.5", className)}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogClose render={<Button variant="outline" />}>
          {m.ui_close()}
        </DialogClose>
      )}
    </div>
  );
}

/** @systomic-allow className layout */
function DialogTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof DialogTitlePrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <DialogTitlePrimitive
      className={cn(
        "font-heading text-base leading-none font-medium",
        className
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof DialogDescriptionPrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <DialogDescriptionPrimitive
      className={cn(
        "text-muted-foreground *:[a]:hover:text-foreground text-sm *:[a]:underline *:[a]:underline-offset-3",
        className
      )}
      {...props}
    />
  );
}

export {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
};

/** The controller of a dialog its component creates once: open it from a menu item or any code (ui-sdk controllers). */
function useDialogController() {
  return useState(createDialogController)[0];
}

/** What `useDialogController` gives: pass it to `Dialog` and call its `open()`. */
type DialogController = ReturnType<typeof createDialogController>;

export { useDialogController };

export type { DialogController };

export { Dialog, DialogClose, DialogTrigger } from "@ui-sdk/react/dialog";
