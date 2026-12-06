"use client";

import type { DrawerContentState } from "@ui-sdk/react/drawer";
import { createContext, use } from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@zenvie/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  useDrawerController,
} from "@zenvie/ui/drawer";
import type { DrawerController } from "@zenvie/ui/drawer";

import { useIsMobile } from "#/hooks/use-mobile.ts";

const AsDrawer = createContext(false);

function ResponsiveDialog<Payload = unknown>({
  controller,
  onOpenChange,
  children,
}: {
  controller: ResponsiveDialogController<Payload>;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}): ReactElement {
  const asDrawer = useIsMobile();

  const handleOpenChange = (open: boolean): void => {
    onOpenChange?.(open);
  };

  return (
    <AsDrawer value={asDrawer}>
      {asDrawer ? (
        <Drawer controller={controller} onOpenChange={handleOpenChange}>
          {children}
        </Drawer>
      ) : (
        <Dialog controller={controller} onOpenChange={handleOpenChange}>
          {children}
        </Dialog>
      )}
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
}): ReactElement {
  return use(AsDrawer) ? (
    <DrawerContent<Payload> className={className} size={size}>
      {children}
    </DrawerContent>
  ) : (
    <DialogContent<Payload> className={className}>{children}</DialogContent>
  );
}

function ResponsiveDialogHeader(props: ComponentProps<"div">): ReactElement {
  return use(AsDrawer) ? (
    <DrawerHeader {...props} />
  ) : (
    <DialogHeader {...props} />
  );
}

function ResponsiveDialogFooter(props: ComponentProps<"div">): ReactElement {
  return use(AsDrawer) ? (
    <DrawerFooter {...props} />
  ) : (
    <DialogFooter {...props} />
  );
}

function ResponsiveDialogTitle(props: PartProps): ReactElement {
  return use(AsDrawer) ? (
    <DrawerTitle {...props} />
  ) : (
    <DialogTitle {...props} />
  );
}

function ResponsiveDialogDescription(props: PartProps): ReactElement {
  return use(AsDrawer) ? (
    <DrawerDescription {...props} />
  ) : (
    <DialogDescription {...props} />
  );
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
  useResponsiveDialogController,
};

export type { ResponsiveDialogController };
