import { FriendWishlists } from "#/modules/friends/friend-wishlists.tsx";

export const FriendWishlistsPage = ({
  handle,
}: {
  readonly handle: string;
}) => (
  <div className="flex flex-1 flex-col">
    <FriendWishlists handle={handle} />
  </div>
);
