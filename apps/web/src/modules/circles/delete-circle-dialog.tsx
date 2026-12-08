import { useMutation } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { Schema } from "effect";

import type { Circle } from "@zenvie/contracts/circles/circle";
import { CircleNotFound } from "@zenvie/contracts/circles/circle";
import { m } from "@zenvie/i18n/messages";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zenvie/ui/alert-dialog";
import type { AlertDialogController } from "@zenvie/ui/alert-dialog";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidate } from "#/lib/invalidate.ts";
import { OnlineOnly } from "#/modules/offline/online-only.tsx";

const isNotFound = Schema.is(CircleNotFound);

/**
 * Asks before deleting the Circle, saying that its Friends stay and that a
 * Wishlist shared with it alone becomes Only me.
 */
export const DeleteCircleDialog = ({
  circle: { id, name },
  controller,
}: {
  readonly circle: Circle;
  readonly controller: AlertDialogController;
}) => {
  const settle = async (context: { readonly client: QueryClient }) => {
    controller.close();
    toast.success(m.circles_deleted({ name }));
    await invalidate(context, api.circles.key());
  };

  const remove = useMutation(
    api.circles.delete.mutationOptions({
      onError: async (error, _variables, _onMutateResult, context) => {
        if (isNotFound(error)) {
          await settle(context);

          return;
        }

        toast.error(m.circles_delete_failed({ name }));
      },
      onSuccess: async (_data, _variables, _onMutateResult, context) => {
        await settle(context);
      },
    })
  );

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
          <OnlineOnly className="grid">
            {(offline) => (
              <AlertDialogAction
                disabled={remove.isPending || offline}
                onClick={() => {
                  remove.mutate({ params: { id } });
                }}
                variant="destructive"
              >
                {m.circles_delete()}
              </AlertDialogAction>
            )}
          </OnlineOnly>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
