import { m } from "@zenvie/i18n/messages";

import { usePageTitle } from "#/modules/app/use-page-title.ts";
import { useMyWishlist } from "#/modules/wishlists/my-wishlists.ts";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";
import { WishlistById } from "#/modules/wishlists/wishlist-by-id.tsx";

export const WishlistPage = ({
  detail,
  id,
}: {
  readonly detail: WishDetailState;
  readonly id: string;
}) => {
  const name = useMyWishlist(id).read.data?.name;

  usePageTitle(name, m.wishlists_page_title());

  return (
    <div className="flex flex-1 flex-col">
      <WishlistById detail={detail} id={id} />
    </div>
  );
};
