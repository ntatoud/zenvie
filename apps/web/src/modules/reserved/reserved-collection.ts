import type { QueryFunctionContext } from "@tanstack/react-query";
import { Array as Arr, Order, Schema } from "effect";

import {
  ReservedGroup,
  ReservedWish,
} from "@zenvie/contracts/wishlists/reserved";

import { api } from "#/lib/api.ts";
import { listCollection } from "#/lib/list-collection.ts";

const KeptReservation = Schema.Struct({
  id: Schema.String,
  owner: ReservedGroup.fields.owner,
  position: Schema.Int,
  reservation: ReservedWish,
});

type Kept = typeof KeptReservation.Type;

const reservedOptions = () => {
  const options = api.wishlists.reserved.queryOptions();

  return {
    queryFn: async (context: QueryFunctionContext<typeof options.queryKey>) => {
      const groups = await options.queryFn(context);

      const kept: Kept[] = [];

      for (const { owner, reservations } of groups) {
        for (const reservation of reservations) {
          kept.push({
            id: reservation.wishId,
            owner,
            position: kept.length,
            reservation,
          });
        }
      }

      return kept;
    },
    queryKey: options.queryKey,
  };
};

/**
 * The User's Reservations (ADR 0019), one row per Reservation, keyed by its
 * Wish's id, under the key of `api.wishlists.reserved`: invalidating it reads
 * them again.
 */
export const {
  collectionOf: reservedCollection,
  useCollection: useReservedCollection,
  useLiveList: useLiveReserved,
} = listCollection({
  id: "reserved",
  listOptions: reservedOptions,
  schema: KeptReservation,
});

/** The order the server lists Reservations in. */
export const IN_SERVER_ORDER = Order.mapInput(
  Order.Number,
  ({ position }: Kept) => position
);

/** The Reservations of `kept`, grouped by Owner in the order they come. */
export const groupedByOwner = (kept: readonly Kept[]) =>
  Arr.reduce(
    kept,
    new Array<typeof ReservedGroup.Type>(),
    (groups, { owner, reservation }) => {
      const last = groups.at(-1);

      return last?.owner.id === owner.id
        ? [
            ...groups.slice(0, -1),
            { owner, reservations: [...last.reservations, reservation] },
          ]
        : [...groups, { owner, reservations: [reservation] }];
    }
  );
