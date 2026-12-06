import type { Circle } from "@zenvie/contracts/circles/circle";

import { friendCount } from "#/modules/circles/friend-count.ts";

export const circleOption = (circle: Circle) => ({
  description: friendCount(circle.friendCount),
  label: circle.name,
  value: circle.id,
});
