import { RiAddLine, RiEyeOffLine } from "@remixicon/react";
import { useId } from "react";

import type { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import { useConfirm } from "@zenvie/ui/alert-dialog";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import {
  DeleteSecretWishDialog,
  useDeleteSecretWish,
} from "#/modules/friends/delete-secret-wish-dialog.tsx";
import {
  FriendWishCard,
  FriendWishDetail,
} from "#/modules/friends/friend-wish-card.tsx";
import type { FriendWishlistTarget } from "#/modules/friends/friend-wish-changes.ts";
import { SecretWishDialog } from "#/modules/friends/secret-wish-dialog.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";
import { WishGrid } from "#/modules/wishlists/wish-card-body.tsx";
import { useWishDetail } from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

type SecretWish = typeof FriendSecretWish.Type;

const AddedBy = ({ wish }: { readonly wish: SecretWish }) => (
  <span className="text-muted-foreground truncate text-xs">
    {wish.isMine
      ? m.friends_secret_wish_added_by_you()
      : m.friends_secret_wish_added_by({ name: wish.addedBy.displayName })}
  </span>
);

interface SecretWishActions {
  readonly edit: ResponsiveDialogController<SecretWish | null>;
  readonly remove: (wish: SecretWish) => Promise<void>;
}

const MySecretWishActions = ({
  actions,
  unsaved,
  wish,
}: {
  readonly actions: SecretWishActions;
  readonly unsaved: boolean;
  readonly wish: SecretWish;
}) => (
  <>
    <WriteButton
      disabled={unsaved}
      onClick={async () => {
        await actions.edit.open({ payload: wish });
      }}
      size="lg"
      variant="secondary"
    >
      {m.wishes_edit()}
    </WriteButton>
    <WriteButton
      disabled={unsaved}
      onClick={async () => {
        await actions.remove(wish);
      }}
      size="lg"
      variant="destructive"
    >
      {m.wishes_delete()}
    </WriteButton>
  </>
);

/**
 * The Secret Wishes of `target`, and what I can do with them; one of
 * `unsavedIds`, not added by the server yet, offers nothing to change.
 */
export const SecretWishes = ({
  detail: pageDetail,
  target,
  unsavedIds,
  wishes,
}: {
  readonly detail?: WishDetailState | undefined;
  readonly target: FriendWishlistTarget;
  readonly unsavedIds?: ReadonlySet<string>;
  readonly wishes: readonly SecretWish[];
}) => {
  const headingId = useId();
  const wishForm = useResponsiveDialogController<SecretWish | null>();
  const confirmDelete = useConfirm<SecretWish>();
  const remove = useDeleteSecretWish(confirmDelete, target);
  const name = target.ownerName;
  const detail = useWishDetail(pageDetail);

  const actions: SecretWishActions = { edit: wishForm, remove };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-heading text-base font-semibold" id={headingId}>
            {m.friends_secret_wishes_title()}
          </h2>
          <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
            <RiEyeOffLine aria-hidden className="size-4 shrink-0" />
            {m.friends_secret_wishes_hidden({ name })}
          </p>
        </div>
        <WriteButton
          aria-label={m.friends_secret_wish_add()}
          onClick={async () => {
            await wishForm.open({ payload: null });
          }}
          size="sm"
          variant="secondary"
        >
          <RiAddLine aria-hidden />
          {m.friends_secret_wish_add_short()}
        </WriteButton>
      </div>
      {wishes.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {m.friends_secret_wishes_none({ name })}
        </p>
      ) : (
        <WishGrid
          onOpen={(id) => {
            detail.onOpenChange(id);
          }}
          wishes={wishes}
        >
          {(wish, open) => (
            <FriendWishCard
              byline={<AddedBy wish={wish} />}
              onOpen={open}
              target={target}
              unsaved={unsavedIds?.has(wish.id)}
              wish={wish}
            />
          )}
        </WishGrid>
      )}
      <FriendWishDetail
        detail={detail}
        renderMore={(wish, unsaved) =>
          wish.isMine && (
            <MySecretWishActions
              actions={actions}
              unsaved={unsaved}
              wish={wish}
            />
          )
        }
        noteLabel={(wish) =>
          wish.isMine
            ? m.wishes_detail_note()
            : m.friends_wish_detail_note({ name: wish.addedBy.displayName })
        }
        target={target}
        unsavedIds={unsavedIds}
        wishes={wishes}
      />
      <SecretWishDialog controller={wishForm} target={target} />
      <DeleteSecretWishDialog confirm={confirmDelete} ownerName={name} />
    </section>
  );
};
