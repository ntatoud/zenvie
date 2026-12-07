import { RiAddLine, RiEyeOffLine } from "@remixicon/react";
import { useId } from "react";

import type { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import { useConfirm } from "@zenvie/ui/alert-dialog";
import { Button, buttonVariants } from "@zenvie/ui/button";
import {
  ResponsiveDialogTrigger,
  useResponsiveDialogController,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import {
  DeleteSecretWishDialog,
  useDeleteSecretWish,
} from "#/modules/friends/delete-secret-wish-dialog.tsx";
import {
  FriendWishCard,
  FriendWishDetail,
} from "#/modules/friends/friend-wish-card.tsx";
import { SecretWishDialog } from "#/modules/friends/secret-wish-dialog.tsx";
import type { SecretWishTarget } from "#/modules/friends/secret-wish-dialog.tsx";
import { wishGridClassName } from "#/modules/wishlists/wish-card-body.tsx";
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
  wish,
}: {
  readonly actions: SecretWishActions;
  readonly wish: SecretWish;
}) => (
  <>
    <ResponsiveDialogTrigger
      className={buttonVariants({ size: "lg", variant: "secondary" })}
      controller={actions.edit}
      payload={wish}
    >
      {m.wishes_edit()}
    </ResponsiveDialogTrigger>
    <Button
      onClick={async () => {
        await actions.remove(wish);
      }}
      size="lg"
      variant="destructive"
    >
      {m.wishes_delete()}
    </Button>
  </>
);

export const SecretWishes = ({
  detail: pageDetail,
  target,
  wishes,
}: {
  readonly detail?: WishDetailState | undefined;
  readonly target: SecretWishTarget;
  readonly wishes: readonly SecretWish[];
}) => {
  const headingId = useId();
  const wishForm = useResponsiveDialogController<SecretWish | null>();
  const confirmDelete = useConfirm<SecretWish>();
  const remove = useDeleteSecretWish(confirmDelete);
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
        <Button
          aria-label={m.friends_secret_wish_add()}
          onClick={async () => {
            await wishForm.open({ payload: null });
          }}
          size="sm"
          variant="secondary"
        >
          <RiAddLine aria-hidden />
          {m.friends_secret_wish_add_short()}
        </Button>
      </div>
      {wishes.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {m.friends_secret_wishes_none({ name })}
        </p>
      ) : (
        <ul className={wishGridClassName}>
          {wishes.map((wish) => (
            <FriendWishCard
              byline={<AddedBy wish={wish} />}
              currency={target.currency}
              key={wish.id}
              onOpen={() => {
                detail.onOpenChange(wish.id);
              }}
              ownerName={name}
              wish={wish}
            />
          ))}
        </ul>
      )}
      <FriendWishDetail
        currency={target.currency}
        detail={detail}
        renderMore={(wish) =>
          wish.isMine && <MySecretWishActions actions={actions} wish={wish} />
        }
        noteLabel={(wish) =>
          wish.isMine
            ? m.wishes_detail_note()
            : m.friends_wish_detail_note({ name: wish.addedBy.displayName })
        }
        ownerName={name}
        wishes={wishes}
      />
      <SecretWishDialog controller={wishForm} target={target} />
      <DeleteSecretWishDialog confirm={confirmDelete} ownerName={name} />
    </section>
  );
};
