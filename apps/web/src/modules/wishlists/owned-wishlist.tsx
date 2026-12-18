import type { ReactNode } from "react";

import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import { useConfirm } from "@zenvie/ui/alert-dialog";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useFeatureFlag } from "#/modules/feature-flags/use-feature-flag.ts";
import { ArchiveWishDialog } from "#/modules/wishlists/archive-wish-dialog.tsx";
import { CopyWishDialog } from "#/modules/wishlists/copy-wish-dialog.tsx";
import type { CopiedWish } from "#/modules/wishlists/copy-wish-dialog.tsx";
import {
  DeleteWishDialog,
  useConfirmedDeleteWish,
} from "#/modules/wishlists/delete-wish-dialog.tsx";
import { OwnedWishlistHeader } from "#/modules/wishlists/owned-wishlist-header.tsx";
import type { WishActions } from "#/modules/wishlists/wish-card.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";
import { WishDialog } from "#/modules/wishlists/wish-dialog.tsx";
import { WishesSection } from "#/modules/wishlists/wishes-section.tsx";

export const OwnedWishlist = ({
  back,
  detail,
  wishlist,
}: {
  readonly back?: ReactNode;
  readonly detail?: WishDetailState | undefined;
  readonly wishlist: Wishlist;
}) => {
  const wishForm = useResponsiveDialogController<OwnedWish | null>();
  const archive = useResponsiveDialogController<OwnedWish>();
  const copyOn = useFeatureFlag("copy-wish");
  const copy = useResponsiveDialogController<CopiedWish>();
  const confirmDelete = useConfirm<OwnedWish>();
  const remove = useConfirmedDeleteWish(confirmDelete, wishlist.id);

  const actions: WishActions = {
    archive,
    copy: copyOn ? copy : undefined,
    edit: wishForm,
    remove,
  };

  const openAdd = async () => {
    await wishForm.open({ payload: null });
  };

  return (
    <>
      <OwnedWishlistHeader back={back} onAdd={openAdd} wishlist={wishlist} />
      <WishesSection
        actions={actions}
        detail={detail}
        onAdd={openAdd}
        wishlist={wishlist}
      />
      <WishDialog controller={wishForm} wishlist={wishlist} />
      <ArchiveWishDialog controller={archive} wishlistId={wishlist.id} />
      <CopyWishDialog
        controller={copy}
        description={m.wishes_copy_description()}
        none={m.wishes_copy_none()}
        wishlist={wishlist}
      />
      <DeleteWishDialog confirm={confirmDelete} />
    </>
  );
};
