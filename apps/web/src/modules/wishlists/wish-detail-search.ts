import { useRouter } from "@tanstack/react-router";
import { Schema } from "effect";
import { useState } from "react";

import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

/** The search of a page of Wishes: the Wish whose detail is open. */
export const WishDetailSearch = Schema.Struct({
  wish: Schema.optionalKey(Schema.String),
});

type Search = typeof WishDetailSearch.Type;

/**
 * The open Wish of a page, read from its search and set through its route's
 * `navigate`. Opening a detail adds a history entry, so Back closes it, and
 * closing it goes back over that entry; one opened from a link, or from
 * another detail, is replaced instead.
 */
export const useWishDetailSearch = (
  search: Search,
  navigate: (options: {
    readonly replace: boolean;
    readonly resetScroll: false;
    readonly search: Search;
  }) => Promise<void>
) => {
  const { history } = useRouter();
  const [pushedAt, setPushedAt] = useState<number | null>(null);
  // WARNING: held until the search catches up, or a swiped-away drawer springs back.
  const [pending, setPending] = useState<{ readonly id: string | null }>();
  const fromSearch = search.wish ?? null;

  if (pending !== undefined && pending.id === fromSearch) {
    setPending(undefined);
  }

  const openId = pending === undefined ? fromSearch : pending.id;

  const go = (id: string | null, replace: boolean) => {
    void navigate({
      replace,
      resetScroll: false,
      search: id === null ? {} : { wish: id },
    });
  };

  return {
    onOpenChange: (id) => {
      const index = history.location.state.__TSR_index;

      setPending({ id });

      if (id !== null && openId === null) {
        setPushedAt(index + 1);
        go(id, false);
      } else if (id === null && pushedAt === index) {
        setPushedAt(null);
        history.back();
      } else {
        go(id, true);
      }
    },
    openId,
  } satisfies WishDetailState;
};
