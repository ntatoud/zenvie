import { m } from "@zenvie/i18n/messages";

export const friendCount = (count: number): string => {
  if (count === 0) {
    return m.circles_friend_count_none();
  }

  if (count === 1) {
    return m.circles_friend_count_one();
  }

  return m.circles_friend_count_many({ count });
};
