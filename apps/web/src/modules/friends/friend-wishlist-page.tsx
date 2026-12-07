import { useQuery } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { usePageTitle } from "#/modules/app/use-page-title.ts";
import {
  friendWishlistHeading,
  friendWishlistQuery,
} from "#/modules/friends/friend-wishes.ts";
import { FriendWishlist } from "#/modules/friends/friend-wishlist.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

export const FriendWishlistPage = ({
  detail,
  handle,
  wishlistId,
}: {
  readonly detail: WishDetailState;
  readonly handle: string;
  readonly wishlistId: string;
}) => {
  const friendWishlist = useQuery(friendWishlistQuery(handle, wishlistId));

  usePageTitle(
    friendWishlist.data === undefined
      ? undefined
      : friendWishlistHeading(friendWishlist.data).title,
    m.friends_title()
  );

  return (
    <div className="flex flex-1 flex-col">
      <FriendWishlist detail={detail} handle={handle} wishlistId={wishlistId} />
    </div>
  );
};
