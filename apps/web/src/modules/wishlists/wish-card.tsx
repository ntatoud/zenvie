import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { WriteButton } from "#/modules/offline/write-button.tsx";
import { CopyWishButton } from "#/modules/wishlists/copy-wish-dialog.tsx";
import type { CopiedWish } from "#/modules/wishlists/copy-wish-dialog.tsx";
import {
  OwnWishDetail,
  WishDetailActions,
  WishLinkButton,
} from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

export interface WishActions {
  readonly archive: ResponsiveDialogController<OwnedWish>;
  readonly copy: ResponsiveDialogController<CopiedWish> | undefined;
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
          <WriteButton
            disabled={unsaved}
            onClick={async () => {
              await actions.edit.open({ payload: wish });
            }}
            size="lg"
          >
            {m.wishes_edit()}
          </WriteButton>
          {wish.url !== null && (
            <WishLinkButton primary={false} url={wish.url} />
          )}
          <CopyWishButton
            controller={actions.copy}
            disabled={unsaved}
            wish={wish}
          />
          <WriteButton
            disabled={unsaved}
            onClick={async () => {
              await actions.archive.open({ payload: wish });
            }}
            size="lg"
            variant="secondary"
          >
            {m.wishes_archive()}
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
        </WishDetailActions>
      );
    }}
  </OwnWishDetail>
);
