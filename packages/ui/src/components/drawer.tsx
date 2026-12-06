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
  ReactElement,
  ReactNode,
} from "react";

/** Room left above a field and its label when the drawer brings it into view, as ui-sdk leaves around the control. */
const revealMargin = 16;

/**
 * Scrolls the label of a newly focused field into view. ui-sdk then reveals only the control, and finds it already
 * in view; it runs after this, as a listener on the content while this one captures.
 */
function revealLabel(event: FocusEvent<HTMLDivElement>): void {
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
  size = "default",
  ...props
}: Omit<
  ComponentProps<typeof DrawerContentPrimitive>,
  "className" | "children" | "render"
> & {
  className?: string | undefined;
  children?: ReactNode | ((state: DrawerContentState<Payload>) => ReactNode);
  size?: "default" | "tall" | undefined;
}): ReactElement {
  return (
    <>
      <DrawerBackdropPrimitive className="fixed inset-0 size-full bg-black/30 supports-backdrop-filter:backdrop-blur-sm" />
      {/* On a touch screen ui-sdk places the content with `position: absolute` in a viewport 120px taller than the
          screen: a margin there moves nothing and `100%` reaches under the bottom edge. So the content is a clear
          frame whose padding keeps the card off the bottom edge (the home indicator of an iPhone, or the on-screen
          keyboard), and its height follows the part of the screen you can see. */}
      <DrawerContentPrimitive<Payload>
        className={cn(
          "flex w-full flex-col px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] outline-none in-data-keyboard:max-h-[calc(var(--visual-viewport-height)-0.75rem)] in-data-keyboard:pb-3",
          size === "tall"
            ? "max-h-[calc(var(--visual-viewport-height,100dvh)-4rem)]"
            : "max-h-[calc(var(--visual-viewport-height,100dvh)-6rem)]"
        )}
        // ui-sdk has resolved a function child with the state by the time it calls `render`.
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
              {/* Scrolls, so that the drawer can bring a focused field into view. */}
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

function DrawerHeader({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="drawer-header"
      className={cn("flex flex-col gap-1.5 text-center", className)}
      {...props}
    />
  );
}

/** Stacks its buttons, the last on top, like `DialogFooter` on a phone: one footer serves both. */
function DrawerFooter({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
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
}): ReactElement {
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
}): ReactElement {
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
function useDrawerController<Payload = unknown>(): DrawerController<Payload> {
  return useState(() => createDrawerController<Payload>())[0];
}

/** What `useDrawerController` gives: pass it to `Drawer` and call its `open()`. */
type DrawerController<Payload = unknown> = DrawerControllerPrimitive<Payload>;

export { useDrawerController };

export type { DrawerController };

export { Drawer, DrawerClose, DrawerTrigger } from "@ui-sdk/react/drawer";
