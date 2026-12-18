import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { Schema } from "effect";

import type { ContributionInput } from "@zenvie/contracts/wishlists/contribution";
import { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import type { FriendReservation } from "@zenvie/contracts/wishlists/friend-wishlist";
import type { WishInput } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { invalidateOnSettled } from "#/lib/invalidate.ts";
import {
  optimistically,
  savedAs,
  settleOptimistically,
  unlessGone,
} from "#/lib/optimistic-change.ts";
import { signedInUser } from "#/modules/auth/current-user.ts";
import {
  RESERVATION_KEYS,
  refusalMessage,
} from "#/modules/friends/friend-wishes.ts";
import {
  friendWishlistCollection,
  noteSaved,
  noteUnsaved,
} from "#/modules/friends/friend-wishlists-collection.ts";
import type { FriendWishlistRow } from "#/modules/friends/friend-wishlists-collection.ts";
import type { NewReservation } from "#/modules/friends/reservation-dialog.tsx";

type ReservationJson = typeof FriendReservation.Encoded;

const NOT_SHARED: NewReservation = {
  openToSharing: false,
  purchasePrice: null,
};

type MutableReservation = {
  -readonly [
    Key in keyof ReservationJson
  ]: ReservationJson[Key] extends readonly (infer Item)[]
    ? Item[]
    : ReservationJson[Key];
};

type ReservationSetting =
  | Pick<ReservationJson, "openToSharing">
  | Pick<ReservationJson, "purchasePrice">;

type WishRow = Exclude<FriendWishlistRow, { readonly kind: "heading" }>;

type Payload = typeof WishInput.Type;

/** The opened Friend's Wishlist a change goes to: `handle` is one `friendHandle` returned. */
export interface FriendWishlistPlace {
  readonly handle: string;
  readonly wishlistId: string;
}

/** An opened Friend's Wishlist, and what its Wishes show and changes need. */
export interface FriendWishlistTarget extends FriendWishlistPlace {
  readonly currency: string;
  readonly ownerName: string;
}

const READ_AGAIN = invalidateOnSettled(...RESERVATION_KEYS);

const encodeSecret = Schema.encodeSync(FriendSecretWish);

const me = (queryClient: QueryClient) => {
  const { displayName, id } = signedInUser(queryClient);

  return { displayName, id };
};

const useOpened = ({ handle, wishlistId }: FriendWishlistPlace) => {
  const queryClient = useQueryClient();
  const opened = friendWishlistCollection(queryClient, handle, wishlistId);

  const keyOf = (wishId: string) =>
    opened.has(`wish:${wishId}`) ? `wish:${wishId}` : `secret:${wishId}`;

  const wishRow = (key: string) => {
    const row = opened.get(key);

    return row === undefined || row.kind === "heading" ? undefined : row;
  };

  const confirm = async (key: string, changed: (row: WishRow) => WishRow) => {
    const row = wishRow(key);

    if (row !== undefined) {
      await unlessGone(opened.utils.writeUpdate(changed(row)));
    }
  };

  return { confirm, keyOf, opened, queryClient };
};

const myReservation = (
  reserver: ReservationJson["reserver"],
  comment: string | null,
  { openToSharing, purchasePrice }: NewReservation
) =>
  ({
    comment,
    contributions: [],
    isMine: true,
    openToSharing,
    purchasePrice,
    reserver,
    updatedSinceReserved: false,
  }) satisfies ReservationJson;

type Opened = ReturnType<typeof useOpened>;

const useUpdateReservation =
  (opened: Opened["opened"], keyOf: Opened["keyOf"]) =>
  (wishId: string, change: (reservation: MutableReservation) => void) => {
    opened.update(keyOf(wishId), (draft) => {
      if (draft.kind !== "heading" && draft.wish.reservation !== null) {
        change(draft.wish.reservation);
      }
    });
  };

const withReservation = (row: WishRow, reservation: ReservationJson | null) => {
  const changed: WishRow =
    row.kind === "wish"
      ? { ...row, wish: { ...row.wish, reservation } }
      : { ...row, wish: { ...row.wish, reservation } };

  return changed;
};

/**
 * Reserves a Wish of an opened Friend's Wishlist, edits the comment, sharing
 * or Purchase price of my Reservation, or cancels it: each shows at once,
 * and a refusal puts it back with a toast that says why. Every Friend's
 * Wishlist and Reserved are read again once the server answered.
 */
export const useReservationChanges = (place: FriendWishlistPlace) => {
  const { confirm, keyOf, opened, queryClient } = useOpened(place);

  const reserveWish = useMutation(
    api.wishlists.reserveWish.mutationOptions(READ_AGAIN)
  );

  const editReservation = useMutation(
    api.wishlists.editReservation.mutationOptions(READ_AGAIN)
  );

  const cancelReservation = useMutation(
    api.wishlists.cancelReservation.mutationOptions(READ_AGAIN)
  );

  const setReservationSharing = useMutation(
    api.wishlists.setReservationSharing.mutationOptions(READ_AGAIN)
  );

  const setReservationPurchasePrice = useMutation(
    api.wishlists.setPurchasePrice.mutationOptions(READ_AGAIN)
  );

  const updateReservation = useUpdateReservation(opened, keyOf);

  const setReservation = (
    wishId: string,
    reservation: ReservationJson | null
  ) => {
    opened.update(keyOf(wishId), (draft) => {
      if (draft.kind !== "heading") {
        draft.wish.reservation =
          reservation === null
            ? null
            : { ...reservation, contributions: [...reservation.contributions] };
      }
    });
  };

  const reserve = async (
    wishId: string,
    comment: string | null,
    reserving: NewReservation
  ) => {
    const reservation = myReservation(me(queryClient), comment, reserving);
    const { openToSharing, purchasePrice } = reserving;

    await optimistically({
      change: () => {
        setReservation(wishId, reservation);
      },
      failed: refusalMessage(m.friends_wish_reserve_failed),
      save: async () => {
        const saved = await reserveWish.mutateAsync({
          params: { id: wishId },
          payload: {
            comment,
            ...(openToSharing && { openToSharing }),
            ...(purchasePrice !== null && { purchasePrice }),
          },
        });

        toast.success(m.friends_wish_reserved_toast());
        await confirm(keyOf(wishId), (row) =>
          withReservation(row, {
            ...reservation,
            comment: saved.comment,
            openToSharing: saved.openToSharing,
            purchasePrice: saved.purchasePrice,
          })
        );
      },
    });
  };

  const editComment = async (wishId: string, comment: string | null) => {
    await optimistically({
      change: () => {
        updateReservation(wishId, (reservation) => {
          reservation.comment = comment;
        });
      },
      failed: refusalMessage(m.friends_wish_edit_comment_failed),
      save: async () => {
        const saved = await editReservation.mutateAsync({
          params: { id: wishId },
          payload: { comment },
        });

        await confirm(keyOf(wishId), (row) =>
          withReservation(
            row,
            row.wish.reservation === null
              ? null
              : { ...row.wish.reservation, comment: saved.comment }
          )
        );
      },
    });
  };

  const cancel = async (wishId: string) => {
    await optimistically({
      change: () => {
        setReservation(wishId, null);
      },
      failed: refusalMessage(m.friends_wish_cancel_failed),
      save: async () => {
        await cancelReservation.mutateAsync({ params: { id: wishId } });
        toast.success(m.friends_wish_cancelled_toast());
        await confirm(keyOf(wishId), (row) => withReservation(row, null));
      },
    });
  };

  const setSetting = async <Setting extends ReservationSetting>(
    wishId: string,
    setting: Setting,
    failed: () => string,
    send: (payload: Setting) => Promise<Setting>
  ) => {
    await optimistically({
      change: () => {
        updateReservation(wishId, (reservation) => {
          Object.assign(reservation, setting);
        });
      },
      failed: refusalMessage(failed),
      save: async () => {
        const saved = await send(setting);

        await confirm(keyOf(wishId), (row) =>
          withReservation(
            row,
            row.wish.reservation === null
              ? null
              : { ...row.wish.reservation, ...saved }
          )
        );
      },
    });
  };

  const setSharing = async (wishId: string, openToSharing: boolean) => {
    await setSetting(
      wishId,
      { openToSharing },
      m.friends_wish_sharing_failed,
      async (payload) =>
        await setReservationSharing.mutateAsync({
          params: { id: wishId },
          payload,
        })
    );
  };

  const setPurchasePrice = async (
    wishId: string,
    purchasePrice: number | null
  ) => {
    await setSetting(
      wishId,
      { purchasePrice },
      m.friends_purchase_price_failed,
      async (payload) =>
        await setReservationPurchasePrice.mutateAsync({
          params: { id: wishId },
          payload,
        })
    );
  };

  return { cancel, editComment, reserve, setPurchasePrice, setSharing };
};

type ContributionJson = ReservationJson["contributions"][number];

type ContributionValues = typeof ContributionInput.Type;

const withMyContribution = (
  reservation: ReservationJson,
  mine: ContributionJson | null
) => ({
  ...reservation,
  contributions: [
    ...reservation.contributions.filter(({ isMine }) => !isMine),
    ...(mine === null ? [] : [mine]),
  ],
});

/**
 * Adds, changes or withdraws my Contribution to another Friend's
 * Reservation of a Wish of an opened Friend's Wishlist: each shows at once,
 * and a refusal puts it back with a toast that says why.
 */
export const useContributionChanges = (place: FriendWishlistPlace) => {
  const { confirm, keyOf, opened, queryClient } = useOpened(place);
  const updateReservation = useUpdateReservation(opened, keyOf);

  const contribute = useMutation(
    api.wishlists.contribute.mutationOptions(READ_AGAIN)
  );

  const editContribution = useMutation(
    api.wishlists.editContribution.mutationOptions(READ_AGAIN)
  );

  const withdrawContribution = useMutation(
    api.wishlists.withdrawContribution.mutationOptions(READ_AGAIN)
  );

  const setMine = (wishId: string, mine: ContributionJson | null) => {
    updateReservation(wishId, (reservation) => {
      reservation.contributions = withMyContribution(
        reservation,
        mine
      ).contributions;
    });
  };

  const confirmMine = async (wishId: string, mine: ContributionJson | null) => {
    await confirm(keyOf(wishId), (row) =>
      withReservation(
        row,
        row.wish.reservation === null
          ? null
          : withMyContribution(row.wish.reservation, mine)
      )
    );
  };

  const mine = (values: ContributionValues) =>
    ({
      ...values,
      contributor: me(queryClient),
      isMine: true,
    }) satisfies ContributionJson;

  const save = async (
    wishId: string,
    values: ContributionValues,
    editing: boolean
  ) => {
    await optimistically({
      change: () => {
        setMine(wishId, mine(values));
      },
      failed: refusalMessage(
        editing
          ? m.friends_contribution_edit_failed
          : m.friends_contribution_add_failed
      ),
      save: async () => {
        const request = { params: { id: wishId }, payload: values };

        const saved = await (editing
          ? editContribution.mutateAsync(request)
          : contribute.mutateAsync(request));

        if (!editing) {
          toast.success(m.friends_contribution_added_toast());
        }

        await confirmMine(wishId, mine(saved));
      },
    });
  };

  const withdraw = async (wishId: string) => {
    await optimistically({
      change: () => {
        setMine(wishId, null);
      },
      failed: refusalMessage(m.friends_contribution_withdraw_failed),
      save: async () => {
        await withdrawContribution.mutateAsync({ params: { id: wishId } });
        toast.success(m.friends_contribution_withdrawn_toast());
        await confirmMine(wishId, null);
      },
    });
  };

  return {
    add: async (wishId: string, values: ContributionValues) => {
      await save(wishId, values, false);
    },
    edit: async (wishId: string, values: ContributionValues) => {
      await save(wishId, values, true);
    },
    withdraw,
  };
};

const NEWEST_FIRST = -1;

const secretRow = (wish: typeof FriendSecretWish.Encoded, position: number) =>
  ({
    key: `secret:${wish.id}`,
    kind: "secret",
    position,
    wish,
  }) satisfies WishRow;

const useAddSecretWish = (place: FriendWishlistPlace) => {
  const { opened, queryClient } = useOpened(place);

  const { mutateAsync } = useMutation(
    api.wishlists.addSecretWish.mutationOptions(READ_AGAIN)
  );

  return async (payload: Payload, giving: boolean) => {
    const now = new Date();
    const unsavedId = crypto.randomUUID();
    const reserver = me(queryClient);

    const position =
      Math.min(
        0,
        ...opened.toArray.flatMap((row) =>
          row.kind === "secret" ? [row.position] : []
        )
      ) + NEWEST_FIRST;

    let savedId: string | undefined;

    noteUnsaved(unsavedId);

    const refusal = await settleOptimistically({
      change: () => {
        opened.insert(
          secretRow(
            {
              ...payload,
              addedBy: reserver,
              contentUpdatedAt: now,
              createdAt: now,
              id: unsavedId,
              isMine: true,
              pictureUrl: null,
              reservation: giving
                ? myReservation(reserver, null, NOT_SHARED)
                : null,
            },
            position
          )
        );
      },
      save: async () => {
        const saved = await mutateAsync({
          params: { handle: place.handle, id: place.wishlistId },
          payload: { ...payload, reserve: giving },
        });

        savedId = saved.id;
        noteSaved(unsavedId, saved.id);
        await opened.utils.writeUpsert(
          secretRow(encodeSecret(saved), position)
        );
      },
    });

    return savedAs(refusal, savedId);
  };
};

const useEditSecretWish = (place: FriendWishlistPlace) => {
  const { confirm, opened } = useOpened(place);

  const { mutateAsync } = useMutation(
    api.wishlists.editSecretWish.mutationOptions(READ_AGAIN)
  );

  return async (id: string, payload: Payload) => {
    const key = `secret:${id}`;

    const refusal = await settleOptimistically({
      change: () => {
        opened.update(key, (draft) => {
          if (draft.kind === "secret") {
            draft.wish.contentUpdatedAt = new Date();
            draft.wish.note = payload.note;
            draft.wish.price = payload.price;
            draft.wish.title = payload.title;
            draft.wish.url = payload.url;
          }
        });
      },
      save: async () => {
        const edited = await mutateAsync({ params: { id }, payload });

        await confirm(key, (row) => ({ ...row, wish: encodeSecret(edited) }));
      },
    });

    return savedAs(refusal, id);
  };
};

const deleteRefusal = (refusalTag: string | undefined) =>
  refusalTag === "SecretWishReserved"
    ? m.friends_secret_wish_reserved_by_other()
    : refusalMessage(m.friends_secret_wish_delete_failed)(refusalTag);

const useDeleteSecretWish = (place: FriendWishlistPlace) => {
  const { opened } = useOpened(place);

  const { mutateAsync } = useMutation(
    api.wishlists.deleteSecretWish.mutationOptions(READ_AGAIN)
  );

  return async (id: string) => {
    const key = `secret:${id}`;

    await optimistically({
      change: () => {
        opened.delete(key);
      },
      failed: deleteRefusal,
      save: async () => {
        await mutateAsync({ params: { id } });
        await unlessGone(opened.utils.writeDelete(key));
      },
    });
  };
};

/**
 * Adds, edits or deletes a Secret Wish of an opened Friend's Wishlist: each
 * shows at once, and a refusal takes it back with a toast that says why. A
 * new one shows under a temporary id until the server added it; `add` and
 * `edit` resolve with its id once saved, the refusal's `_tag` once refused.
 */
export const useSecretWishChanges = (place: FriendWishlistPlace) => ({
  add: useAddSecretWish(place),
  edit: useEditSecretWish(place),
  remove: useDeleteSecretWish(place),
});
