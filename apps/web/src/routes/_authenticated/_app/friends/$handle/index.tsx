import { createFileRoute } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import {
  friendHandle,
  friendWishlistsCollection,
} from "#/modules/friends/friend-wishlists-collection.ts";
import { FriendWishlistsPage } from "#/modules/friends/friend-wishlists-page.tsx";

const FriendWishlistsRoute = () => {
  const { handle } = Route.useParams();

  return <FriendWishlistsPage handle={handle} />;
};

export const Route = createFileRoute("/_authenticated/_app/friends/$handle/")({
  component: FriendWishlistsRoute,
  loader: ({ context, params: { handle } }) => {
    const friend = friendHandle(handle);

    if (friend !== null) {
      friendWishlistsCollection(context.queryClient, friend)
        .preload()
        .catch(reportError);
    }
  },
  head: () => ({ meta: [{ title: pageTitle(m.friends_title()) }] }),
});
