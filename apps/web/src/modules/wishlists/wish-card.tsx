import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import { buttonVariants } from "@zenvie/ui/button";
import { ResponsiveDialogTrigger } from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { OnlineOnly } from "#/modules/offline/online-only.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";
import {
  OwnWishDetail,
  WishDetailActions,
  WishLinkButton,
} from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

export interface WishActions {
  readonly archive: ResponsiveDialogController<OwnedWish>;
  readonly edit: ResponsiveDialogController<OwnedWish | null>;
  readonly remove: (wish: OwnedWish) => Promise<void>;
}

export const OwnedWishDetail = ({
  actions,
  currency,
  detail,
  unsavedIds,
  wishes,
}: {
  readonly actions: WishActions;
  readonly currency: string;
  readonly detail: WishDetailState;
  /** Wishes the server has not added yet: their id is temporary, so no change goes out. */
  readonly unsavedIds: ReadonlySet<string>;
  readonly wishes: readonly OwnedWish[];
}) => (
  <OwnWishDetail currency={currency} detail={detail} wishes={wishes}>
    {(wish) => {
      const unsaved = unsavedIds.has(wish.id);

      return (
        <WishDetailActions>
          <OnlineOnly>
            {(offline) => (
              <ResponsiveDialogTrigger
                className={buttonVariants({ size: "lg" })}
                controller={actions.edit}
                disabled={unsaved || offline}
                payload={wish}
              >
                {m.wishes_edit()}
              </ResponsiveDialogTrigger>
            )}
          </OnlineOnly>
          {wish.url !== null && (
            <WishLinkButton primary={false} url={wish.url} />
          )}
          <OnlineOnly>
            {(offline) => (
              <ResponsiveDialogTrigger
                className={buttonVariants({ size: "lg", variant: "secondary" })}
                controller={actions.archive}
                disabled={unsaved || offline}
                payload={wish}
              >
                {m.wishes_archive()}
              </ResponsiveDialogTrigger>
            )}
          </OnlineOnly>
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
        </WishDetailActions>
      );
    }}
  </OwnWishDetail>
);
