"use client";

import {
  createDrawerController,
  DrawerBackdrop as DrawerBackdropPrimitive,
  DrawerContent as DrawerContentPrimitive,
  DrawerDescription as DrawerDescriptionPrimitive,
  DrawerTitle as DrawerTitlePrimitive,
} from "@ui-sdk/react/drawer";
import type {
  DrawerContentState,
  DrawerController as DrawerControllerPrimitive,
} from "@ui-sdk/react/drawer";
import { cn } from "cn";
import { useState } from "react";
import type {
  ComponentProps,
  FocusEvent,
  PointerEventHandler,
  ReactNode,
} from "react";

const revealMargin = 16;

function revealLabel(event: FocusEvent<HTMLDivElement>) {
  const body = event.currentTarget;

  const field =
    event.target instanceof Element
      ? event.target.closest("[data-slot=field]")
      : null;

  if (!field || !body.contains(field)) {
    return;
  }

  const visibleTop = Math.max(
    body.getBoundingClientRect().top,
    body.ownerDocument.defaultView?.visualViewport?.offsetTop ?? 0
  );

  const delta = field.getBoundingClientRect().top - revealMargin - visibleTop;

  if (delta < 0) {
    body.scrollBy({ top: delta });
  }
}

/**
 * A card that rises from the bottom of the screen; `Sheet` is the full-height panel from a side. A `tall` one leaves
 * less of the page above it, for content that would otherwise scroll by a few pixels.
 */
function DrawerContent<Payload = unknown>({
  className,
  children,
  onBackdropPointerDown,
  size = "default",
  ...props
}: Omit<
  ComponentProps<typeof DrawerContentPrimitive>,
  "className" | "children" | "render"
> & {
  className?: string | undefined;
  children?: ReactNode | ((state: DrawerContentState<Payload>) => ReactNode);
  onBackdropPointerDown?: PointerEventHandler<HTMLDivElement> | undefined;
  size?: "default" | "tall" | undefined;
}) {
  // WARNING: on touch ui-sdk places the content in a viewport 120px taller than the screen, so a margin there moves nothing and 100% reaches under the bottom edge.
  return (
    <>
      <DrawerBackdropPrimitive
        className="fixed inset-0 size-full bg-black/30 data-closed:pointer-events-none supports-backdrop-filter:backdrop-blur-sm"
        onPointerDown={onBackdropPointerDown}
      />
      <DrawerContentPrimitive<Payload>
        className={cn(
          "flex w-full origin-top [scale:calc(1-var(--drawer-stack,0)*0.05)] flex-col px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] outline-none in-data-keyboard:max-h-[calc(var(--visual-viewport-height)-0.75rem)] in-data-keyboard:pb-3 data-closed:pointer-events-none",
          size === "tall"
            ? "max-h-[calc(var(--visual-viewport-height,100dvh)-4rem)]"
            : "max-h-[calc(var(--visual-viewport-height,100dvh)-6rem)]"
        )}
        render={({ children: resolved, ...frame }) => (
          <div {...frame}>
            <div
              data-slot="drawer-card"
              className={cn(
                "bg-popover text-popover-foreground ring-foreground/5 dark:ring-foreground/10 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-4xl pt-3 text-sm shadow-xl ring-1",
                className
              )}
            >
              <div
                aria-hidden
                className="bg-input mx-auto h-1.5 w-12 shrink-0 rounded-full"
              />
              <div
                data-slot="drawer-body"
                className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pt-3 pb-6"
                onFocusCapture={revealLabel}
              >
                {resolved}
              </div>
            </div>
          </div>
        )}
        {...props}
      >
        {children}
      </DrawerContentPrimitive>
    </>
  );
}

function DrawerHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn("flex flex-col gap-1.5 text-center", className)}
      {...props}
    />
  );
}

/** Stacks its buttons, the last on top, like `DialogFooter` on a phone: one footer serves both. */
function DrawerFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn("mt-auto flex flex-col-reverse gap-2", className)}
      {...props}
    />
  );
}

function DrawerTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof DrawerTitlePrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <DrawerTitlePrimitive
      className={cn(
        "font-heading text-base leading-none font-medium",
        className
      )}
      {...props}
    />
  );
}

function DrawerDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof DrawerDescriptionPrimitive>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <DrawerDescriptionPrimitive
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

export {
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
};

/** The controller of a drawer its component creates once; `open({ payload })` tells the content what it opened for. */
function useDrawerController<Payload = unknown>() {
  return useState(() => createDrawerController<Payload>())[0];
}

/** What `useDrawerController` gives: pass it to `Drawer` and call its `open()`. */
type DrawerController<Payload = unknown> = DrawerControllerPrimitive<Payload>;

export { useDrawerController };

export type { DrawerController };

export { Drawer, DrawerClose, DrawerTrigger } from "@ui-sdk/react/drawer";
