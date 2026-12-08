import { useMutation } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import { DateTime } from "effect";

import type { Audience } from "@zenvie/contracts/wishlists/audience";
import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { isPastOn, WISHLIST_LIMIT } from "@zenvie/contracts/wishlists/wishlist";
import type {
  NewWishlist,
  Wishlist,
} from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { optimistically, unlessGone } from "#/lib/optimistic-change.ts";
import {
  storedWishlist,
  storedWishlistFields,
  useWishlistsCollection,
} from "#/modules/wishlists/wishlists-collection.ts";
import type { StoredWishlist } from "#/modules/wishlists/wishlists-collection.ts";

type Draft = { -readonly [Key in keyof StoredWishlist]: StoredWishlist[Key] };

const today = () => DateTime.formatIsoDateUtc(DateTime.nowUnsafe());

const confirmedFields = (saved: Wishlist) => ({
  ...storedWishlistFields(saved),
  isPast: isPastOn(saved.eventDate, today()),
});

const useWishlistChange = <Payload, Failure>(
  options: UseMutationOptions<
    Wishlist,
    Failure,
    { readonly params: { readonly id: string }; readonly payload: Payload }
  >,
  apply: (draft: Draft, payload: Payload) => void,
  failed: () => string
) => {
  const collection = useWishlistsCollection();
  const { mutateAsync } = useMutation(options);

  return async (id: string, payload: Payload) =>
    await optimistically({
      change: () => {
        collection.update(id, (draft) => {
          apply(draft, payload);
        });
      },
      failed,
      save: async () => {
        const saved = await mutateAsync({ params: { id }, payload });
        await unlessGone(collection.utils.writeUpdate(confirmedFields(saved)));
      },
    });
};

export const useRenameWishlist = () =>
  useWishlistChange(
    api.wishlists.rename.mutationOptions(),
    (draft, { name }) => {
      draft.name = name;
    },
    m.wishlists_rename_failed
  );

export const useChangeCurrency = () =>
  useWishlistChange(
    api.wishlists.changeCurrency.mutationOptions(),
    (draft, { currency }) => {
      draft.currency = currency;
    },
    m.wishlists_currency_failed
  );

export const useSetEventDate = () =>
  useWishlistChange(
    api.wishlists.setEventDate.mutationOptions(),
    (draft, { eventDate }) => {
      draft.eventDate = eventDate;
      draft.isPast = isPastOn(eventDate, today());
    },
    m.wishlists_event_date_failed
  );

const ownedAudienceOf = (audience: typeof Audience.Type) =>
  audience.kind === "some"
    ? { ...audience, friendCount: new Set(audience.friendIds).size }
    : audience;

export const useSetAudience = () =>
  useWishlistChange(
    api.wishlists.setAudience.mutationOptions(),
    (draft, { audience }) => {
      draft.audience = ownedAudienceOf(audience);
    },
    m.wishlists_audience_failed
  );

export const useDeleteWishlist = () => {
  const collection = useWishlistsCollection();
  const { mutateAsync } = useMutation(api.wishlists.delete.mutationOptions());

  return async (id: string) =>
    await optimistically({
      change: () => {
        collection.delete(id);
      },
      failed: () => m.wishlists_delete_failed(),
      save: async () => {
        await mutateAsync({ params: { id } });
        await unlessGone(collection.utils.writeDelete(id));
      },
    });
};

const createFailed = (refusalTag: string | undefined) =>
  refusalTag === "WishlistLimitReached"
    ? m.wishlists_limit_reached({ limit: WISHLIST_LIMIT })
    : m.wishlists_create_failed();

/**
 * Shows the new Wishlist at once, under a temporary id, and creates it.
 * Resolves with the server's id, or `undefined` once a refusal took the
 * Wishlist back out and said why.
 */
export const useCreateWishlist = () => {
  const collection = useWishlistsCollection();
  const { mutateAsync } = useMutation(api.wishlists.create.mutationOptions());

  return async (payload: typeof NewWishlist.Type) => {
    const audience = ownedAudienceOf(
      payload.audience ?? { kind: "all-friends" }
    );

    const eventDate = payload.eventDate ?? null;
    let createdId: string | undefined;

    const created = await optimistically({
      change: () => {
        collection.insert(
          storedWishlist(
            new ListedWishlist({
              audience,
              createdAt: DateTime.nowUnsafe(),
              currency: payload.currency,
              eventDate,
              id: crypto.randomUUID(),
              isPast: isPastOn(eventDate, today()),
              name: payload.name,
              wishCount: 0,
            })
          )
        );
      },
      failed: createFailed,
      save: async () => {
        const saved = await mutateAsync({ payload });
        createdId = saved.id;
        await collection.utils.writeUpsert({
          ...confirmedFields(saved),
          wishCount: 0,
        });
      },
    });

    return created ? createdId : undefined;
  };
};
