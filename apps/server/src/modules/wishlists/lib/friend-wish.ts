import {
  FriendSecretWish,
  FriendWish,
} from "@zenvie/contracts/wishlists/friend-wishlist";

import type { ContributionRow } from "#/modules/reservations/index.ts";
import type {
  FriendWishRow,
  SecretWishRow,
} from "#/modules/wishlists/lib/friend-wishlist-queries.ts";

type WithPictureUrl<Row> = Omit<Row, "pictureHash"> & {
  readonly pictureUrl: string | null;
};

type Contribution = typeof ContributionRow.Type;

/**
 * The Contributions a Friend sees, by Wish: `null` while the `contributions`
 * Feature flag is off, which hides them, and the sharing and Purchase price of
 * every Reservation.
 */
export type SeenContributions = ReadonlyMap<
  string,
  readonly Contribution[]
> | null;

const friendContribution =
  (userId: string) =>
  ({
    amount,
    comment,
    contributorDisplayName,
    contributorId,
  }: Contribution) => ({
    amount,
    comment,
    contributor: { displayName: contributorDisplayName, id: contributorId },
    isMine: contributorId === userId,
  });

const friendWishFields = (
  userId: string,
  {
    openToSharing,
    purchasePrice,
    reservationComment,
    reserverDisplayName,
    reserverId,
    updatedSinceReserved,
    ...wish
  }: WithPictureUrl<typeof FriendWishRow.Type>,
  contributions: SeenContributions
) => {
  const isMine = reserverId === userId;

  return {
    ...wish,
    reservation:
      reserverId === null || reserverDisplayName === null
        ? null
        : {
            comment: reservationComment,
            contributions: (contributions?.get(wish.id) ?? []).map(
              friendContribution(userId)
            ),
            isMine,
            openToSharing: contributions !== null && openToSharing === true,
            purchasePrice: contributions === null ? null : purchasePrice,
            reserver: { displayName: reserverDisplayName, id: reserverId },
            updatedSinceReserved: isMine && updatedSinceReserved === true,
          },
  };
};

export const friendWish = (
  userId: string,
  row: WithPictureUrl<typeof FriendWishRow.Type>,
  contributions: SeenContributions
) => FriendWish.make(friendWishFields(userId, row, contributions));

export const friendSecretWish = (
  userId: string,
  {
    adderDisplayName,
    adderId,
    ...row
  }: WithPictureUrl<typeof SecretWishRow.Type>,
  contributions: SeenContributions
) =>
  FriendSecretWish.make({
    ...friendWishFields(userId, row, contributions),
    addedBy: { displayName: adderDisplayName, id: adderId },
    isMine: adderId === userId,
  });
