import { RiAddLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { PageHeader } from "#/modules/app/page-header.tsx";
import { OnlineOnly } from "#/modules/offline/online-only.tsx";
import { CreateWishlistDialog } from "#/modules/wishlists/create-wishlist-dialog.tsx";
import { useMyWishlists } from "#/modules/wishlists/my-wishlists.ts";
import { WishlistsList } from "#/modules/wishlists/wishlists-list.tsx";

export const MyWishlistsPage = () => {
  const create = useResponsiveDialogController();

  const hasWishlists = useMyWishlists().read.data.length > 0;

  const openCreate = () => {
    void create.open();
  };

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader
        action={
          hasWishlists ? (
            <OnlineOnly>
              {(disabled) => (
                <Button disabled={disabled} onClick={openCreate}>
                  <RiAddLine aria-hidden data-icon="inline-start" />
                  {m.wishlists_create()}
                </Button>
              )}
            </OnlineOnly>
          ) : undefined
        }
        title={m.wishlists_page_title()}
      />
      <WishlistsList onCreate={openCreate} />
      <CreateWishlistDialog controller={create} />
    </div>
  );
};
