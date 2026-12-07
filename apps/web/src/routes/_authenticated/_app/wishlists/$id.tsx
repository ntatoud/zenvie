import { createFileRoute } from "@tanstack/react-router";
import { Schema } from "effect";

import {
  WishDetailSearch,
  useWishDetailSearch,
} from "#/modules/wishlists/wish-detail-search.ts";
import { WishlistPage } from "#/modules/wishlists/wishlist-page.tsx";
import { wishlistsRouteOptions } from "#/modules/wishlists/wishlists-route-options.ts";

const WishlistRoute = () => {
  const { id } = Route.useParams();
  const detail = useWishDetailSearch(Route.useSearch(), Route.useNavigate());

  return <WishlistPage detail={detail} id={id} />;
};

export const Route = createFileRoute("/_authenticated/_app/wishlists/$id")({
  validateSearch: Schema.toStandardSchemaV1(WishDetailSearch),
  component: WishlistRoute,
  ...wishlistsRouteOptions,
});
