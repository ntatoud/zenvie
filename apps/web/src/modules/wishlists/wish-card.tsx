import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import { Button, buttonVariants } from "@zenvie/ui/button";
import { ResponsiveDialogTrigger } from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { WishCardLayout } from "#/modules/wishlists/wish-card-body.tsx";
import {
  useShownWish,
  WishDetail,
  WishDetailActions,
} from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

export interface WishActions {
  readonly archive: ResponsiveDialogController<OwnedWish>;
  readonly edit: ResponsiveDialogController<OwnedWish | null>;
  readonly remove: (wish: OwnedWish) => Promise<void>;
}

/** A Wish of My Wishlist as a card: tapping it opens its detail. */
export const WishCard = ({
  currency,
  onOpen,
  wish,
}: {
  readonly currency: string;
  readonly onOpen?: () => void;
  readonly wish: OwnedWish;
}) => <WishCardLayout currency={currency} onOpen={onOpen} wish={wish} />;

export const OwnedWishDetail = ({
  actions,
  currency,
  detail,
  wishes,
}: {
  readonly actions: WishActions;
  readonly currency: string;
  readonly detail: WishDetailState;
  readonly wishes: readonly OwnedWish[];
}) => {
  const { open, wish } = useShownWish(wishes, detail);

  return (
    <WishDetail
      currency={currency}
      noteLabel={m.wishes_detail_note()}
      onClose={() => {
        detail.onOpenChange(null);
      }}
      open={open}
      wish={wish}
    >
      {wish !== undefined && (
        <WishDetailActions>
          <ResponsiveDialogTrigger
            className={buttonVariants({ size: "lg" })}
            controller={actions.edit}
            payload={wish}
          >
            {m.wishes_edit()}
          </ResponsiveDialogTrigger>
          <ResponsiveDialogTrigger
            className={buttonVariants({ size: "lg", variant: "secondary" })}
            controller={actions.archive}
            payload={wish}
          >
            {m.wishes_archive()}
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
        </WishDetailActions>
      )}
    </WishDetail>
  );
};
