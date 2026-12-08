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
}) => (
  <div className="flex flex-1 flex-col">
    <FriendWishlist detail={detail} handle={handle} wishlistId={wishlistId} />
  </div>
);
