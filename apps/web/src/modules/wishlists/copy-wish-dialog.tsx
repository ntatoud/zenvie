import { RiFileCopyLine } from "@remixicon/react";

import type { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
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
import { useMyWishlists } from "#/modules/wishlists/my-wishlists.ts";
import type { WishContent } from "#/modules/wishlists/wish-card-body.tsx";
import { useCopyWish } from "#/modules/wishlists/wish-changes.ts";

/** The Wish to copy: its id, and what the dialog shows of it. */
export type CopiedWish = WishContent & { readonly id: string };

const TargetLabel = ({
  priceStays,
  target,
}: {
  readonly priceStays: boolean;
  readonly target: ListedWishlist;
}) => (
  <span className="flex flex-col items-start">
    <span>{target.name}</span>
    {priceStays && (
      <span className="text-muted-foreground text-xs font-normal">
        {m.wishes_copy_no_price({ currency: target.currency })}
      </span>
    )}
  </span>
);

/** Opens "Copy to…" for `wish`; nothing while `controller` is absent. */
export const CopyWishButton = ({
  controller,
  disabled = false,
  wish,
}: {
  readonly controller: ResponsiveDialogController<CopiedWish> | undefined;
  readonly disabled?: boolean;
  readonly wish: CopiedWish;
}) =>
  controller !== undefined && (
    <WriteButton
      disabled={disabled}
      onClick={async () => {
        await controller.open({ payload: wish });
      }}
      size="lg"
      variant="secondary"
    >
      <RiFileCopyLine aria-hidden />
      {m.wishes_copy()}
    </WriteButton>
  );

/**
 * "Copy to…": the User's other saved Wishlists, each a button that copies the
 * Wish there. A target in another currency says the price stays behind.
 */
export const CopyWishDialog = ({
  controller,
  wishlist,
}: {
  readonly controller: ResponsiveDialogController<CopiedWish>;
  readonly wishlist: Wishlist;
}) => {
  const { read, unsaved } = useMyWishlists();
  const copy = useCopyWish();

  const targets = read.data.filter(
    ({ id }) => id !== wishlist.id && !unsaved.has(id)
  );

  return (
    <ResponsiveDialog controller={controller}>
      <ResponsiveDialogContent<CopiedWish>>
        {({ payload: wish }) =>
          wish !== undefined && (
            <>
              <ResponsiveDialogHeader>
                <ResponsiveDialogTitle>
                  {m.wishes_copy_title({ title: wish.title })}
                </ResponsiveDialogTitle>
                <ResponsiveDialogDescription>
                  {targets.length === 0
                    ? m.wishes_copy_none()
                    : m.wishes_copy_description()}
                </ResponsiveDialogDescription>
              </ResponsiveDialogHeader>
              <div className="flex flex-col gap-2 empty:hidden">
                {targets.map((target) => (
                  <WriteButton
                    className="h-auto justify-start py-2 text-left"
                    key={target.id}
                    onClick={() => {
                      controller.close();
                      copy(wish.id, target);
                    }}
                    size="lg"
                    variant="outline"
                    wrapperClassName="grid"
                  >
                    <TargetLabel
                      priceStays={
                        wish.price !== null &&
                        target.currency !== wishlist.currency
                      }
                      target={target}
                    />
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
