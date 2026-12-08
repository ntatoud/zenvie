"use client";

import type { DrawerContentState } from "@ui-sdk/react/drawer";
import { cn } from "cn";
import { createContext, use } from "react";
import type { ComponentProps, PointerEvent, ReactNode } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@zenvie/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  useDrawerController,
} from "@zenvie/ui/drawer";
import type { DrawerController } from "@zenvie/ui/drawer";

import { useIsMobile } from "#/hooks/use-mobile.ts";

const AsDrawer = createContext(false);

const Dismiss = createContext<(() => void) | undefined>(undefined);

// WARNING: ui-sdk lands a press during a nested dialog's exit on it, so the backdrop below closes its own dialog then.
const dismissPastExit =
  (dismiss: (() => void) | undefined) =>
  (event: PointerEvent<HTMLDivElement>) => {
    const backdrop = event.currentTarget;

    if (
      dismiss !== undefined &&
      Object.hasOwn(backdrop.dataset, "open") &&
      backdrop.ownerDocument.querySelector("[data-nested][data-closed]")
    ) {
      dismiss();
    }
  };

/** @systomic-parts ResponsiveDialogContent ResponsiveDialogTitle */
function ResponsiveDialog<Payload = unknown>({
  onOpenChange,
  children,
  ...options
}: {
  controller?: ResponsiveDialogController<Payload>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}) {
  const asDrawer = useIsMobile();

  const handleOpenChange = (open: boolean) => {
    onOpenChange?.(open);
  };

  const dismiss =
    options.open === undefined
      ? undefined
      : () => {
          handleOpenChange(false);
        };

  return (
    <AsDrawer value={asDrawer}>
      <Dismiss value={dismiss}>
        {asDrawer ? (
          <Drawer {...options} onOpenChange={handleOpenChange}>
            {children}
          </Drawer>
        ) : (
          <Dialog {...options} onOpenChange={handleOpenChange}>
            {children}
          </Dialog>
        )}
      </Dismiss>
    </AsDrawer>
  );
}

interface PartProps {
  className?: string | undefined;
  children?: ReactNode;
}

type ResponsiveDialogContentState<Payload> = Pick<
  DrawerContentState<Payload>,
  "open" | "payload"
>;

/**
 * `size` reaches the drawer only: a dialog on a laptop has room. A function child gets the `payload` the
 * controller opened it with.
 */
function ResponsiveDialogContent<Payload = unknown>({
  size,
  className,
  children,
}: {
  className?: string | undefined;
  children?:
    | ReactNode
    | ((state: ResponsiveDialogContentState<Payload>) => ReactNode);
  size?: "default" | "tall" | undefined;
}) {
  const onBackdropPointerDown = dismissPastExit(use(Dismiss));

  return use(AsDrawer) ? (
    <DrawerContent<Payload>
      className={className}
      onBackdropPointerDown={onBackdropPointerDown}
      size={size}
    >
      {children}
    </DrawerContent>
  ) : (
    <DialogContent<Payload>
      className={className}
      onBackdropPointerDown={onBackdropPointerDown}
    >
      {children}
    </DialogContent>
  );
}

function ResponsiveDialogHeader(props: ComponentProps<"div">) {
  return use(AsDrawer) ? (
    <DrawerHeader {...props} />
  ) : (
    <DialogHeader {...props} />
  );
}

function ResponsiveDialogFooter(props: ComponentProps<"div">) {
  return use(AsDrawer) ? (
    <DrawerFooter {...props} />
  ) : (
    <DialogFooter {...props} />
  );
}

const titleSizes = {
  default: undefined,
  lg: "text-xl leading-snug font-bold tracking-tight break-words",
};

/** @systomic-allow className layout */
function ResponsiveDialogTitle({
  className,
  size = "default",
  ...props
}: PartProps & { size?: keyof typeof titleSizes | undefined }) {
  const classes = cn(titleSizes[size], className);

  return use(AsDrawer) ? (
    <DrawerTitle className={classes} {...props} />
  ) : (
    <DialogTitle className={classes} {...props} />
  );
}

function ResponsiveDialogDescription(props: PartProps) {
  return use(AsDrawer) ? (
    <DrawerDescription {...props} />
  ) : (
    <DialogDescription {...props} />
  );
}

/**
 * Opens the dialog of `controller` with `payload`. Placed inside another
 * dialog, it stacks the new one on top, so closing it goes back to the first.
 */
function ResponsiveDialogTrigger<Payload>({
  children,
  ...options
}: {
  className: string;
  children?: ReactNode;
  controller: ResponsiveDialogController<Payload>;
  disabled?: boolean;
  payload?: Payload;
}) {
  const Trigger = useIsMobile() ? DrawerTrigger : DialogTrigger;

  return <Trigger {...options}>{children}</Trigger>;
}

/** A drawer's controller, which a dialog takes too: the one the dialog is created with keeps working across sizes. */
const useResponsiveDialogController = useDrawerController;

type ResponsiveDialogController<Payload = unknown> = DrawerController<Payload>;

export {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
  useResponsiveDialogController,
};

export type { ResponsiveDialogController };
