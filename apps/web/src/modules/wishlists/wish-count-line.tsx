import { RiGiftLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";

const wishCount = (count: number): string => {
  if (count === 0) {
    return m.wishlists_wish_count_none();
  }

  if (count === 1) {
    return m.wishlists_wish_count_one();
  }

  return m.wishlists_wish_count_many({ count });
};

export const WishCountLine = ({ count }: { readonly count: number }) => (
  <span className="flex items-center gap-1.5">
    <RiGiftLine aria-hidden className="size-3.5 shrink-0" />
    {wishCount(count)}
  </span>
);
