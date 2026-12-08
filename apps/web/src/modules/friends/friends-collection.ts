import { Order } from "effect";

import { Friend } from "@zenvie/contracts/friends/friend";

import { api } from "#/lib/api.ts";
import { listCollection } from "#/lib/list-collection.ts";

const friends = listCollection({
  id: "friends",
  listOptions: () => api.friends.list.queryOptions(),
  schema: Friend,
});

export const {
  collectionOf: friendsCollection,
  read: readFriend,
  useCollection: useFriendsCollection,
} = friends;

const byName = Order.make<Friend>(
  (left, right) =>
    Order.String(left.displayName, right.displayName) ||
    Order.String(left.id, right.id)
);

/** The User's Friends, a removal not yet confirmed included, in the server's order. */
export const useMyFriends = () => friends.useLiveList(byName);
