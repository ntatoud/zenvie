import { useQuery } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { usePageTitle } from "#/modules/app/use-page-title.ts";
import {
  friendWishlistHeading,
  friendWishlistQuery,
} from "#/modules/friends/friend-wishes.ts";
import { FriendWishlist } from "#/modules/friends/friend-wishlist.tsx";

export const FriendWishlistPage = ({
  handle,
  wishlistId,
}: {
  readonly handle: string;
  readonly wishlistId: string;
}) => {
  // The same query as the Wishlist's: read once.
  const friendWishlist = useQuery(friendWishlistQuery(handle, wishlistId));

  usePageTitle(
    friendWishlist.data === undefined
      ? undefined
      : friendWishlistHeading(friendWishlist.data).title,
    m.friends_title()
  );

  return (
    <div className="flex flex-1 flex-col">
      <FriendWishlist handle={handle} wishlistId={wishlistId} />
    </div>
  );
};
