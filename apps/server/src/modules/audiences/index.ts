// Whether a Friend sees a Wishlist lives here, not in wishlists: notifications
// and reservations need it (ADR 0016), and importing wishlists would cycle
// through friends.
export { areFriends, friendSees } from "#/modules/audiences/lib/friend-sees.ts";

export {
  audienceColumn,
  makeAudienceQueries,
  sharedWithAllFriendsColumn,
} from "#/modules/audiences/lib/audience-queries.ts";
