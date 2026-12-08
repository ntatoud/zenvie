import { createOptimisticAction } from "@tanstack/react-db";
import { useMutation } from "@tanstack/react-query";
import { DateTime, Option, Schema } from "effect";

import type { Audience } from "@zenvie/contracts/wishlists/audience";
import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import { isPastOn, WISHLIST_LIMIT } from "@zenvie/contracts/wishlists/wishlist";
import type {
  NewWishlist,
  Wishlist,
} from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { useWishlistsCollection } from "#/modules/wishlists/wishlists-collection.ts";

type Draft = { -readonly [Key in keyof ListedWishlist]: ListedWishlist[Key] };

const today = () => DateTime.formatIsoDateUtc(DateTime.nowUnsafe());

const confirmedFields = (saved: Wishlist) => ({
  audience: saved.audience,
  createdAt: saved.createdAt,
  currency: saved.currency,
  eventDate: saved.eventDate,
  id: saved.id,
  isPast: isPastOn(saved.eventDate, today()),
  name: saved.name,
});

const decodeRefusal = Schema.decodeUnknownOption(
  Schema.Struct({ _tag: Schema.String })
);

const optimistically = async ({
  change,
  failed,
  save,
}: {
  readonly change: () => void;
  readonly failed: (refusalTag: string | undefined) => string;
  readonly save: () => Promise<void>;
}) => {
  let refusalTag: string | undefined;

  const transaction = createOptimisticAction<undefined>({
    mutationFn: async () => {
      try {
        await save();
      } catch (error) {
        // WARNING: the transaction rejects with a plain Error, which drops the endpoint's `_tag`.
        refusalTag = Option.getOrUndefined(decodeRefusal(error))?._tag;
        throw error;
      }
    },
    onMutate: change,
  })(undefined);

  try {
    await transaction.when("settled");

    return true;
  } catch {
    toast.error(failed(refusalTag));

    return false;
  }
};

const useWishlistChange = <Payload>(
  save: (id: string, payload: Payload) => Promise<Wishlist>,
  apply: (draft: Draft, payload: Payload) => void,
  failed: () => string
) => {
  const collection = useWishlistsCollection();

  return async (id: string, payload: Payload) =>
    await optimistically({
      change: () => {
        collection.update(id, (draft) => {
          apply(draft, payload);
        });
      },
      failed,
      save: async () => {
        await collection.utils.writeUpdate(
          confirmedFields(await save(id, payload))
        );
      },
    });
};

export const useRenameWishlist = () => {
  const { mutateAsync } = useMutation(api.wishlists.rename.mutationOptions());

  return useWishlistChange(
    async (id, payload: { readonly name: string }) =>
      await mutateAsync({ params: { id }, payload }),
    (draft, { name }) => {
      draft.name = name;
    },
    m.wishlists_rename_failed
  );
};

export const useChangeCurrency = () => {
  const { mutateAsync } = useMutation(
    api.wishlists.changeCurrency.mutationOptions()
  );

  return useWishlistChange(
    async (id, payload: { readonly currency: string }) =>
      await mutateAsync({ params: { id }, payload }),
    (draft, { currency }) => {
      draft.currency = currency;
    },
    m.wishlists_currency_failed
  );
};

export const useSetEventDate = () => {
  const { mutateAsync } = useMutation(
    api.wishlists.setEventDate.mutationOptions()
  );

  return useWishlistChange(
    async (id, payload: { readonly eventDate: string | null }) =>
      await mutateAsync({ params: { id }, payload }),
    (draft, { eventDate }) => {
      draft.eventDate = eventDate;
      draft.isPast = isPastOn(eventDate, today());
    },
    m.wishlists_event_date_failed
  );
};

const ownedAudienceOf = (audience: typeof Audience.Type) =>
  audience.kind === "some"
    ? { ...audience, friendCount: new Set(audience.friendIds).size }
    : audience;

export const useSetAudience = () => {
  const { mutateAsync } = useMutation(
    api.wishlists.setAudience.mutationOptions()
  );

  return useWishlistChange(
    async (id, payload: { readonly audience: typeof Audience.Type }) =>
      await mutateAsync({ params: { id }, payload }),
    (draft, { audience }) => {
      draft.audience = ownedAudienceOf(audience);
    },
    m.wishlists_audience_failed
  );
};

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
        await collection.utils.writeDelete(id);
      },
    });
};

const createFailed = (refusalTag: string | undefined) =>
  refusalTag === "WishlistLimitReached"
    ? m.wishlists_limit_reached({ limit: WISHLIST_LIMIT })
    : m.wishlists_create_failed();

const listed = (wishlist: Wishlist, wishCount: number) =>
  new ListedWishlist({ ...confirmedFields(wishlist), wishCount });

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
        );
      },
      failed: createFailed,
      save: async () => {
        const saved = await mutateAsync({ payload });
        createdId = saved.id;
        await collection.utils.writeInsert(listed(saved, 0));
      },
    });

    return created ? createdId : undefined;
  };
};
