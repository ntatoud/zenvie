import { Order } from "effect";

import { Circle } from "@zenvie/contracts/circles/circle";

import { api } from "#/lib/api.ts";
import { listCollection } from "#/lib/list-collection.ts";

const circles = listCollection({
  id: "circles",
  listOptions: () => api.circles.list.queryOptions(),
  schema: Circle,
});

export const {
  collectionOf: circlesCollection,
  stored: storedCircle,
  useCollection: useCirclesCollection,
} = circles;

const byName = Order.make<Circle>(
  (left, right) =>
    Order.String(left.name.toLowerCase(), right.name.toLowerCase()) ||
    Order.String(left.id, right.id)
);

/** The User's Circles, a change not yet confirmed included, in the server's order. */
export const useMyCircles = () => circles.useLiveList(byName);
