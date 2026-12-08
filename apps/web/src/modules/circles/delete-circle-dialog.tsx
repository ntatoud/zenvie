import type { Circle } from "@zenvie/contracts/circles/circle";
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
import type { AlertDialogController } from "@zenvie/ui/alert-dialog";

import { useDeleteCircle } from "#/modules/circles/circle-changes.ts";
import { WriteAlertDialogAction } from "#/modules/offline/write-alert-dialog.tsx";

/**
 * Asks before deleting the Circle, saying that its Friends stay and that a
 * Wishlist shared with it alone becomes Only me. It goes at once; a refusal
 * brings it back.
 */
export const DeleteCircleDialog = ({
  circle,
  controller,
}: {
  readonly circle: Circle;
  readonly controller: AlertDialogController;
}) => {
  const remove = useDeleteCircle();
  const { name } = circle;

  const confirm = async () => {
    controller.close();
    await remove(circle);
  };

  return (
    <AlertDialog controller={controller}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {m.circles_delete_title({ name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            <span className="block">{m.circles_delete_friends()}</span>
            <span className="block">{m.circles_delete_audience()}</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{m.common_cancel()}</AlertDialogCancel>
          <WriteAlertDialogAction onClick={confirm} variant="destructive">
            {m.circles_delete()}
          </WriteAlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
