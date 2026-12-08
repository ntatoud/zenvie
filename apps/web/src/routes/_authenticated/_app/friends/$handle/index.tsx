import { createFileRoute } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { friendWishlistsCollection } from "#/modules/friends/friend-wishlists-collection.ts";
import { FriendWishlistsPage } from "#/modules/friends/friend-wishlists-page.tsx";

const FriendWishlistsRoute = () => {
  const { handle } = Route.useParams();

  return <FriendWishlistsPage handle={handle} />;
};

export const Route = createFileRoute("/_authenticated/_app/friends/$handle/")({
  component: FriendWishlistsRoute,
  loader: ({ context, params: { handle } }) => {
    friendWishlistsCollection(context.queryClient, handle)
      .preload()
      .catch(reportError);
  },
  head: () => ({ meta: [{ title: pageTitle(m.friends_title()) }] }),
});
