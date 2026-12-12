import { Effect } from "effect";

import { FeatureFlags } from "#/modules/feature-flags/index.ts";
import { makeContributionQueries } from "#/modules/reservations/index.ts";
import type { SeenContributions } from "#/modules/wishlists/lib/friend-wish.ts";

/**
 * Reads the Contributions to the Reservations of `wishIds`, by Wish, for a
 * Friend's read of them: `null` while the `contributions` Feature flag is off.
 */
export const makeSeenContributions = Effect.gen(
  function* makeSeenContributions() {
    const flags = yield* FeatureFlags;
    const queries = yield* makeContributionQueries;

    return Effect.fn("SeenContributions.of")(function* seenContributions(
      wishIds: readonly string[]
    ) {
      if (!(yield* flags.isEnabled("contributions"))) {
        return null satisfies SeenContributions;
      }

      const rows = yield* queries.contributionsTo(wishIds);
      const byWish = new Map<string, (typeof rows)[number][]>();

      for (const row of rows) {
        byWish.set(row.wishId, [...(byWish.get(row.wishId) ?? []), row]);
      }

      return byWish satisfies SeenContributions;
    });
  }
);
