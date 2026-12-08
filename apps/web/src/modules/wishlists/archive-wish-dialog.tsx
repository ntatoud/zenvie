import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { WriteButton } from "#/modules/offline/write-button.tsx";
import {
  ARCHIVE_REASONS,
  archiveChoice,
} from "#/modules/wishlists/archive-reasons.ts";
import { useArchiveWish } from "#/modules/wishlists/wish-changes.ts";

export const ArchiveWishDialog = ({
  controller,
  wishlistId,
}: {
  readonly controller: ResponsiveDialogController<OwnedWish>;
  readonly wishlistId: string;
}) => {
  const archive = useArchiveWish(wishlistId);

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
                  <WriteButton
                    key={reason}
                    onClick={async () => {
                      controller.close();
                      await archive(wish.id, reason);
                    }}
                    size="lg"
                    variant="outline"
                    wrapperClassName="grid"
                  >
                    {archiveChoice(reason)}
                  </WriteButton>
                ))}
              </div>
            </>
          )
        }
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
