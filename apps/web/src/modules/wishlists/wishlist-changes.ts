import {
  DeleteOperationItemNotFoundError,
  UpdateOperationItemNotFoundError,
} from "@tanstack/query-db-collection";
import { createOptimisticAction } from "@tanstack/react-db";
import { useMutation } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import { DateTime, Option, Schema } from "effect";

import type { Audience } from "@zenvie/contracts/wishlists/audience";
import { ListedWishlist } from "@zenvie/contracts/wishlists/listed-wishlist";
import {
  isPastOn,
  Wishlist,
  WISHLIST_LIMIT,
} from "@zenvie/contracts/wishlists/wishlist";
import type { NewWishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import {
  storedWishlist,
  useWishlistsCollection,
} from "#/modules/wishlists/wishlists-collection.ts";
import type { StoredWishlist } from "#/modules/wishlists/wishlists-collection.ts";

type Draft = { -readonly [Key in keyof StoredWishlist]: StoredWishlist[Key] };

const today = () => DateTime.formatIsoDateUtc(DateTime.nowUnsafe());

const encodeWishlist = Schema.encodeSync(Wishlist);

const confirmedFields = (saved: Wishlist) => ({
  ...encodeWishlist(saved),
  isPast: isPastOn(saved.eventDate, today()),
});

const isGone = (error: Error) =>
  error instanceof UpdateOperationItemNotFoundError ||
  error instanceof DeleteOperationItemNotFoundError;

const unlessGone = async (write: Promise<void>) => {
  try {
    await write;
  } catch (error) {
    if (!(error instanceof Error && isGone(error))) {
      throw error;
    }
  }
};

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
