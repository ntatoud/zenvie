import { createFileRoute } from "@tanstack/react-router";
import { Schema } from "effect";

import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";
import { FriendWishlistPage } from "#/modules/friends/friend-wishlist-page.tsx";
import {
  WishDetailSearch,
  useWishDetailSearch,
} from "#/modules/wishlists/wish-detail-search.ts";

const FriendWishlistRoute = () => {
  const { handle, wishlistId } = Route.useParams();
  const detail = useWishDetailSearch(Route.useSearch(), Route.useNavigate());

  return (
    <FriendWishlistPage
      detail={detail}
      handle={handle}
      wishlistId={wishlistId}
    />
  );
};

export const Route = createFileRoute(
  "/_authenticated/_app/friends/$handle/$wishlistId"
)({
  validateSearch: Schema.toStandardSchemaV1(WishDetailSearch),
  component: FriendWishlistRoute,
  head: () => ({ meta: [{ title: pageTitle(m.friends_title()) }] }),
});
