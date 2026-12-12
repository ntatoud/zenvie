import { Effect } from "effect";

import type { Notifications } from "#/modules/notifications/index.ts";
import type { makeContributorQueries } from "#/modules/reservations/lib/contributor-queries.ts";

type Ended = Effect.Success<
  ReturnType<
    Effect.Success<typeof makeContributorQueries>["endedWithWish"]
  >
>[number];

/**
 * Tells each Friend whose Contribution ended with its Reservation: read the
 * Contributions before the Reservations go, then call this.
 */
export const tellEndedContributions = (
  notifications: Notifications["Service"],
  causedBy: string,
  ended: readonly Ended[]
) =>
  Effect.forEach(
    ended,
    ({ contributorId, ownerName, reserverName, wishId, wishTitle }) =>
      notifications.leave({
        causedBy,
        details: { ownerName, reserverName, wishTitle },
        kind: "contribution-cancelled",
        subjectId: wishId,
        userId: contributorId,
      }),
    { discard: true }
  );
