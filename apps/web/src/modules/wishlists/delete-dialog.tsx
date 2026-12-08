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

import { OnlineOnly } from "#/modules/offline/online-only.tsx";
import { useDeleteWishlist } from "#/modules/wishlists/wishlist-changes.ts";

/**
 * Asks before deleting the Wishlist, which its Owner never sees again. It goes
 * at once, back to `/`: the Wishlist's own page has nothing left to show. A
 * refusal brings it back to the list.
 */
export const DeleteDialog = ({
  wishlist,
  controller,
}: {
  readonly wishlist: Wishlist;
  readonly controller: AlertDialogController;
}) => {
  const navigate = useNavigate();

  const remove = useDeleteWishlist();

  const confirm = async () => {
    controller.close();
    await navigate({ to: "/" });
    await remove(wishlist.id);
  };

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
          <OnlineOnly className="grid">
            {(offline) => (
              <AlertDialogAction
                disabled={offline}
                onClick={confirm}
                variant="destructive"
              >
                {m.wishlists_delete()}
              </AlertDialogAction>
            )}
          </OnlineOnly>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
