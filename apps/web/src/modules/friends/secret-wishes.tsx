import {
  RiAddLine,
  RiDeleteBinLine,
  RiEyeOffLine,
  RiMoreLine,
  RiPencilLine,
} from "@remixicon/react";
import { useId } from "react";

import type { FriendSecretWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import { useConfirm } from "@zenvie/ui/alert-dialog";
import { Button, buttonVariants } from "@zenvie/ui/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@zenvie/ui/menu";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import {
  DeleteSecretWishDialog,
  useDeleteSecretWish,
} from "#/modules/friends/delete-secret-wish-dialog.tsx";
import { FriendWishCard } from "#/modules/friends/friend-wish-card.tsx";
import { SecretWishDialog } from "#/modules/friends/secret-wish-dialog.tsx";
import type { SecretWishTarget } from "#/modules/friends/secret-wish-dialog.tsx";

type SecretWish = typeof FriendSecretWish.Type;

const AddedBy = ({ wish }: { readonly wish: SecretWish }) => (
  <span className="text-muted-foreground truncate text-xs">
    {wish.isMine
      ? m.friends_secret_wish_added_by_you()
      : m.friends_secret_wish_added_by({ name: wish.addedBy.displayName })}
  </span>
);

interface SecretWishActions {
  readonly edit: (wish: SecretWish) => Promise<void>;
  readonly remove: (wish: SecretWish) => Promise<void>;
}

const MySecretWishMenu = ({
  actions,
  wish,
}: {
  readonly actions: SecretWishActions;
  readonly wish: SecretWish;
}) => (
  <Menu>
    <MenuTrigger
      render={
        <button
          aria-label={m.friends_secret_wish_menu()}
          className={buttonVariants({
            className: "absolute top-2 right-2 z-10 shadow-sm",
            size: "icon-sm",
            variant: "secondary",
          })}
          type="button"
        />
      }
    >
      <RiMoreLine aria-hidden />
    </MenuTrigger>
    <MenuContent>
      <MenuItem
        onSelect={async () => {
          await actions.edit(wish);
        }}
      >
        <RiPencilLine aria-hidden />
        {m.wishes_edit()}
      </MenuItem>
      <MenuSeparator />
      <MenuItem
        destructive
        onSelect={async () => {
          await actions.remove(wish);
        }}
      >
        <RiDeleteBinLine aria-hidden />
        {m.wishes_delete()}
      </MenuItem>
    </MenuContent>
  </Menu>
);

export const SecretWishes = ({
  target,
  wishes,
}: {
  readonly target: SecretWishTarget;
  readonly wishes: readonly SecretWish[];
}) => {
  const headingId = useId();
  const wishForm = useResponsiveDialogController<SecretWish | null>();
  const confirmDelete = useConfirm<SecretWish>();
  const remove = useDeleteSecretWish(confirmDelete);
  const name = target.ownerName;

  const actions: SecretWishActions = {
    edit: async (wish) => {
      await wishForm.open({ payload: wish });
    },
    remove,
  };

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
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {wishes.map((wish) => (
            <FriendWishCard
              actions={
                wish.isMine && (
                  <MySecretWishMenu actions={actions} wish={wish} />
                )
              }
              byline={<AddedBy wish={wish} />}
              currency={target.currency}
              key={wish.id}
              ownerName={name}
              wish={wish}
            />
          ))}
        </ul>
      )}
      <SecretWishDialog controller={wishForm} target={target} />
      <DeleteSecretWishDialog confirm={confirmDelete} ownerName={name} />
    </section>
  );
};
