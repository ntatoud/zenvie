import { useQuery } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { usePageTitle } from "#/modules/app/use-page-title.ts";
import { wishlistByIdQueryOptions } from "#/modules/wishlists/wishlist-by-id-query.ts";
import { WishlistById } from "#/modules/wishlists/wishlist-by-id.tsx";

export const WishlistPage = ({ id }: { readonly id: string }) => {
  // The same query as the Wishlist's: read once.
  const name = useQuery(wishlistByIdQueryOptions(id)).data?.name;

  usePageTitle(name, m.wishlists_page_title());

  return (
    <div className="flex flex-1 flex-col">
      <WishlistById id={id} />
    </div>
  );
};
