import { Skeleton } from "@zenvie/ui/skeleton";

import {
  wishCardClassName,
  wishGridClassName,
} from "#/modules/wishlists/wish-card-body.tsx";

const CARDS = ["a", "b", "c", "d"] as const;

/**
 * Wish cards while they load, in the grid and the shape of the real ones (a
 * title, a note, a price and, on a Friend's Wishlist, the Reserve button), so
 * nothing moves when they arrive. Hidden from a screen reader: the caller
 * announces the load.
 */
export const WishCardsSkeleton = ({
  withAction = false,
}: {
  readonly withAction?: boolean;
}) => (
  <div aria-hidden="true" className={wishGridClassName}>
    {CARDS.map((card) => (
      <div className={wishCardClassName} key={card}>
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-5 w-2/3 rounded-full" />
          <Skeleton className="h-4 w-full rounded-full" />
          <Skeleton className="mt-1 h-4 w-14 rounded-full" />
        </div>
        {withAction && <Skeleton className="mt-auto h-8 w-full rounded-full" />}
      </div>
    ))}
  </div>
);
