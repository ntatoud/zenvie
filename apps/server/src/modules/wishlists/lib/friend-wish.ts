import {
  FriendSecretWish,
  FriendWish,
} from "@zenvie/contracts/wishlists/friend-wishlist";

import type {
  FriendWishRow,
  SecretWishRow,
} from "#/modules/wishlists/lib/friend-wishlist-queries.ts";

type WithPictureUrl<Row> = Omit<Row, "pictureHash"> & {
  readonly pictureUrl: string | null;
};

const friendWishFields = (
  userId: string,
  {
    reservationComment,
    reserverDisplayName,
    reserverId,
    updatedSinceReserved,
    ...wish
  }: WithPictureUrl<typeof FriendWishRow.Type>
) => {
  const isMine = reserverId === userId;

  return {
    ...wish,
    reservation:
      reserverId === null || reserverDisplayName === null
        ? null
        : {
            comment: reservationComment,
            isMine,
            reserver: { displayName: reserverDisplayName, id: reserverId },
            updatedSinceReserved: isMine && updatedSinceReserved === true,
          },
  };
};

export const friendWish = (
  userId: string,
  row: WithPictureUrl<typeof FriendWishRow.Type>
) => FriendWish.make(friendWishFields(userId, row));

export const friendSecretWish = (
  userId: string,
  {
    adderDisplayName,
    adderId,
    ...row
  }: WithPictureUrl<typeof SecretWishRow.Type>
) =>
  FriendSecretWish.make({
    ...friendWishFields(userId, row),
    addedBy: { displayName: adderDisplayName, id: adderId },
    isMine: adderId === userId,
  });
