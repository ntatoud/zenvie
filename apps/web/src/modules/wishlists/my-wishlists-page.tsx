import { RiAddLine } from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { api } from "#/lib/api.ts";
import { PageHeader } from "#/modules/app/page-header.tsx";
import { CreateWishlistDialog } from "#/modules/wishlists/create-wishlist-dialog.tsx";
import { WishlistsList } from "#/modules/wishlists/wishlists-list.tsx";

export const MyWishlistsPage = () => {
  const create = useResponsiveDialogController();

  // The same query as the list's: read once.
  const hasWishlists =
    (useQuery(api.wishlists.list.queryOptions()).data?.length ?? 0) > 0;

  const openCreate = () => {
    void create.open();
  };

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader
        action={
          hasWishlists ? (
            <Button onClick={openCreate}>
              <RiAddLine aria-hidden data-icon="inline-start" />
              {m.wishlists_create()}
            </Button>
          ) : undefined
        }
        title={m.wishlists_page_title()}
      />
      <WishlistsList onCreate={openCreate} />
      <CreateWishlistDialog controller={create} />
    </div>
  );
};
