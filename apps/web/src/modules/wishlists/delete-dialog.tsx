import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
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
import { invalidate, toastingFailure } from "#/lib/invalidate.ts";

/**
 * Asks before deleting the Wishlist, which its Owner never sees again. Once
 * deleted, back to `/`: the Wishlist's own page has nothing left to show.
 */
export const DeleteDialog = ({
  wishlist,
  controller,
}: {
  readonly wishlist: Wishlist;
  readonly controller: AlertDialogController;
}) => {
  const navigate = useNavigate();

  const remove = useMutation(
    api.wishlists.delete.mutationOptions({
      ...toastingFailure(m.wishlists_delete_failed),
      onSuccess: async (_data, _variables, _onMutateResult, context) => {
        controller.close();
        // Leave before the list changes: this page would show itself not
        // found. Then drop the Wishlist from it, so `/` and Back find it gone.
        await navigate({ to: "/" });
        const { queryKey } = api.wishlists.list.queryOptions();
        context.client.setQueryData(queryKey, (wishlists) =>
          wishlists?.filter((each) => each.id !== wishlist.id)
        );
        await invalidate(context, queryKey);
      },
    })
  );

  return (
    <AlertDialog controller={controller}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {m.wishlists_delete_title({ name: wishlist.name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {m.wishlists_delete_description()}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{m.wishlists_delete_cancel()}</AlertDialogCancel>
          <AlertDialogAction
            disabled={remove.isPending}
            onClick={() => {
              remove.mutate({ params: { id: wishlist.id } });
            }}
            variant="destructive"
          >
            {m.wishlists_delete()}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
