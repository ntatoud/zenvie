import { useQuery } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { usePageTitle } from "#/modules/app/use-page-title.ts";
import { friendWishlistsQuery } from "#/modules/friends/friend-wishes.ts";
import { FriendWishlists } from "#/modules/friends/friend-wishlists.tsx";

export const FriendWishlistsPage = ({
  handle,
}: {
  readonly handle: string;
}) => {
  // The same query as the list's: read once.
  const friendWishlists = useQuery(friendWishlistsQuery(handle));

  usePageTitle(friendWishlists.data?.owner.displayName, m.friends_title());

  return (
    <div className="flex flex-1 flex-col">
      <FriendWishlists handle={handle} />
    </div>
  );
};
