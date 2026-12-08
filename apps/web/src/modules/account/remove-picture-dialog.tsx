import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import type { User } from "@zenvie/contracts/auth/current-user";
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

import { api } from "#/lib/api.ts";
import { useUpdateCurrentUser } from "#/modules/auth/current-user.ts";
import { OnlineOnly } from "#/modules/offline/online-only.tsx";

export const RemovePictureDialog = ({
  user,
  controller,
}: {
  readonly user: typeof User.Type;
  readonly controller: AlertDialogController;
}) => {
  const [failed, setFailed] = useState(false);
  const updateCurrentUser = useUpdateCurrentUser();

  const remove = useMutation(
    api.me.removePicture.mutationOptions({
      onError: () => {
        setFailed(true);
      },
      onSuccess: async () => {
        controller.close();
        await updateCurrentUser({ ...user, pictureUrl: null });
      },
    })
  );

  return (
    <AlertDialog
      controller={controller}
      onOpenChange={(open) => {
        if (open) {
          setFailed(false);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {m.account_picture_remove_title()}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {m.account_picture_remove_description()}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failed ? (
          <p className="text-destructive text-sm" role="alert">
            {m.account_picture_remove_failed()}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>{m.common_cancel()}</AlertDialogCancel>
          <OnlineOnly className="grid">
            {(offline) => (
              <AlertDialogAction
                disabled={remove.isPending || offline}
                onClick={() => {
                  remove.mutate({});
                }}
                variant="destructive"
              >
                {m.account_picture_remove()}
              </AlertDialogAction>
            )}
          </OnlineOnly>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
