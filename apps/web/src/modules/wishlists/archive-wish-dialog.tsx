import { useMutation } from "@tanstack/react-query";

import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { invalidate, toastingFailure } from "#/lib/invalidate.ts";
import {
  ARCHIVE_REASONS,
  archiveChoice,
} from "#/modules/wishlists/archive-reasons.ts";
import { WISH_KEYS } from "#/modules/wishlists/wishlist-mutations.ts";

/**
 * Asks why the Owner archives the Wish the controller opens it with, one
 * button per reason: the button archives it. It then leaves the Wishes for
 * History.
 */
export const ArchiveWishDialog = ({
  controller,
}: {
  readonly controller: ResponsiveDialogController<OwnedWish>;
}) => {
  const archive = useMutation(
    api.wishlists.archiveWish.mutationOptions({
      ...toastingFailure(m.wishes_archive_failed),
      onSuccess: async (_data, _variables, _onMutateResult, context) => {
        controller.close();
        await invalidate(context, ...WISH_KEYS);
      },
    })
  );

  return (
    <ResponsiveDialog controller={controller}>
      <ResponsiveDialogContent<OwnedWish>>
        {({ payload: wish }) =>
          wish !== undefined && (
            <>
              <ResponsiveDialogHeader>
                <ResponsiveDialogTitle>
                  {m.wishes_archive_title({ title: wish.title })}
                </ResponsiveDialogTitle>
                <ResponsiveDialogDescription>
                  {m.wishes_archive_description()}
                </ResponsiveDialogDescription>
              </ResponsiveDialogHeader>
              <div className="flex flex-col gap-2">
                {ARCHIVE_REASONS.map((reason) => (
                  <Button
                    disabled={archive.isPending}
                    key={reason}
                    onClick={() => {
                      archive.mutate({
                        params: { id: wish.id },
                        payload: { reason },
                      });
                    }}
                    size="lg"
                    variant="outline"
                  >
                    {archiveChoice(reason)}
                  </Button>
                ))}
              </div>
            </>
          )
        }
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
