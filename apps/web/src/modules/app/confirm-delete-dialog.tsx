import { m } from "@zenvie/i18n/messages";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zenvie/ui/alert-dialog";
import type { Confirm } from "@zenvie/ui/alert-dialog";

import { WriteAlertDialogConfirm } from "#/modules/offline/write-alert-dialog.tsx";

/**
 * Asks before deleting what `confirm` was called with, named by `title`: its
 * Delete button answers yes, and the caller deletes it.
 */
export const ConfirmDeleteDialog = <Payload,>({
  confirm,
  description,
  title,
}: {
  readonly confirm: Confirm<Payload>;
  readonly description: string;
  readonly title: (payload: Payload) => string;
}) => (
  <AlertDialog controller={confirm.controller}>
    <AlertDialogContent<Payload>>
      {({ payload }) =>
        payload !== undefined && (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{title(payload)}</AlertDialogTitle>
              <AlertDialogDescription>{description}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{m.common_cancel()}</AlertDialogCancel>
              <WriteAlertDialogConfirm variant="destructive">
                {m.common_delete()}
              </WriteAlertDialogConfirm>
            </AlertDialogFooter>
          </>
        )
      }
    </AlertDialogContent>
  </AlertDialog>
);
