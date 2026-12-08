import type { ComponentProps } from "react";

import { AlertDialogAction, AlertDialogConfirm } from "@zenvie/ui/alert-dialog";

import { OnlineOnly } from "#/modules/offline/online-only.tsx";

/** An `AlertDialogAction` that writes: disabled while offline, saying why. */
export const WriteAlertDialogAction = ({
  disabled = false,
  ...props
}: ComponentProps<typeof AlertDialogAction>) => (
  <OnlineOnly className="grid">
    {(offline) => (
      <AlertDialogAction {...props} disabled={disabled || offline} />
    )}
  </OnlineOnly>
);

/** An `AlertDialogConfirm` whose yes writes: disabled while offline, saying why. */
export const WriteAlertDialogConfirm = ({
  disabled = false,
  ...props
}: ComponentProps<typeof AlertDialogConfirm>) => (
  <OnlineOnly className="grid">
    {(offline) => (
      <AlertDialogConfirm {...props} disabled={disabled || offline} />
    )}
  </OnlineOnly>
);
