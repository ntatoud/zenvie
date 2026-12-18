import { RiCheckLine } from "@remixicon/react";
import type { ReactNode } from "react";

import type { FriendWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useFeatureFlag } from "#/modules/feature-flags/use-feature-flag.ts";
import { useReservationChanges } from "#/modules/friends/friend-wish-changes.ts";
import type { FriendWishlistTarget } from "#/modules/friends/friend-wish-changes.ts";
import {
  ContributionActions,
  ReservationSharing,
} from "#/modules/friends/friend-wish-contributions.tsx";
import { PurchasePriceActions } from "#/modules/friends/purchase-price.tsx";
import { ReservationDialog } from "#/modules/friends/reservation-dialog.tsx";
import type { SaveReservation } from "#/modules/friends/reservation-dialog.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";
import { UpdatedSinceReserved } from "#/modules/reserved/updated-since-reserved.tsx";
import {
  CopyWishButton,
  CopyWishDialog,
} from "#/modules/wishlists/copy-wish-dialog.tsx";
import type { CopiedWish } from "#/modules/wishlists/copy-wish-dialog.tsx";
import { WishCard } from "#/modules/wishlists/wish-card-body.tsx";
import {
  useShownWish,
  WishDetail,
  WishDetailActions,
  WishLinkButton,
} from "#/modules/wishlists/wish-detail.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";

type CardWish = Omit<FriendWish, "brand">;

type Reservation = NonNullable<FriendWish["reservation"]>;

const reservedBy = (reservation: Reservation) =>
  reservation.isMine
    ? m.friends_wish_reserved_by_you()
    : m.friends_wish_reserved_by({ name: reservation.reserver.displayName });

const useSaveReservation = (target: FriendWishlistTarget) => {
  const changes = useReservationChanges(target);

  const save: SaveReservation = async (wish, comment, reserving) => {
    await (wish.reservation === null
      ? changes.reserve(wish.id, comment, reserving)
      : changes.editComment(wish.id, comment));
  };

  return { cancel: changes.cancel, save };
};

const ReserveButton = ({
  target,
  unsaved,
  wish,
}: {
  readonly target: FriendWishlistTarget;
  readonly unsaved: boolean;
  readonly wish: CardWish;
}) => {
  const dialog = useResponsiveDialogController();
  const { save } = useSaveReservation(target);

  return (
    <>
      <WriteButton
        className="w-full font-semibold"
        disabled={unsaved}
        wrapperClassName="relative z-10 grid w-full"
        onClick={async () => {
          await dialog.open();
        }}
        size="sm"
      >
        {m.friends_wish_reserve()}
      </WriteButton>
      <ReservationDialog
        controller={dialog}
        currency={target.currency}
        ownerName={target.ownerName}
        save={save}
        wish={wish}
      />
    </>
  );
};

const ReservedStatus = ({
  reservation,
}: {
  readonly reservation: Reservation;
}) => (
  <span
    className={`flex min-w-0 items-start gap-1.5 text-xs leading-tight font-semibold ${reservation.isMine ? "text-primary" : "text-muted-foreground"}`}
  >
    {reservation.isMine && (
      <RiCheckLine aria-hidden className="size-3.5 shrink-0" />
    )}
    <span className="break-words">{reservedBy(reservation)}</span>
  </span>
);

const CardReservation = ({
  target,
  unsaved,
  wish,
}: {
  readonly target: FriendWishlistTarget;
  readonly unsaved: boolean;
  readonly wish: CardWish;
}) => {
  const { reservation } = wish;

  if (reservation === null) {
    return <ReserveButton target={target} unsaved={unsaved} wish={wish} />;
  }

  return (
    <>
      {reservation.isMine && reservation.updatedSinceReserved && (
        <UpdatedSinceReserved />
      )}
      <ReservedStatus reservation={reservation} />
    </>
  );
};

/** A Wish of `target`; `unsaved` while the server has not added it yet, which leaves nothing to change. */
export const FriendWishCard = ({
  byline,
  onOpen,
  target,
  unsaved = false,
  wish,
}: {
  readonly byline?: ReactNode;
  readonly onOpen?: () => void;
  readonly target: FriendWishlistTarget;
  readonly unsaved?: boolean;
  readonly wish: CardWish;
}) => (
  <WishCard
    byline={byline}
    currency={target.currency}
    footer={<CardReservation target={target} unsaved={unsaved} wish={wish} />}
    onOpen={onOpen}
    wish={wish}
  />
);

const ReservationBox = ({
  currency,
  reservation,
  target,
  wishId,
}: {
  readonly currency: string;
  readonly reservation: Reservation;
  readonly target: FriendWishlistTarget;
  readonly wishId: string;
}) => (
  <div
    className={`flex flex-col gap-2.5 rounded-lg px-4 py-3 ${reservation.isMine ? "bg-secondary text-secondary-foreground" : "bg-muted/60"}`}
  >
    <span className="flex items-center gap-1.5 text-sm font-semibold">
      <RiCheckLine aria-hidden className="size-4 shrink-0" />
      {reservedBy(reservation)}
    </span>
    {reservation.isMine && reservation.updatedSinceReserved && (
      <UpdatedSinceReserved />
    )}
    {reservation.comment !== null && (
      <div className="bg-background/60 flex flex-col gap-0.5 rounded-md px-3 py-2">
        {reservation.isMine && (
          <span className="text-xs opacity-75">
            {m.friends_wish_your_comment()}
          </span>
        )}
        <p className="text-sm leading-normal break-words whitespace-pre-line">
          {reservation.comment}
        </p>
      </div>
    )}
    <ReservationSharing
      currency={currency}
      reservation={reservation}
      target={target}
      wishId={wishId}
    />
  </div>
);

const NONE_UNSAVED: ReadonlySet<string> = new Set();

/**
 * The detail of the open Wish of a Friend's Wishlist, its dialogs stacked on
 * it. `renderMore` adds the actions of a Secret Wish I added. A Wish of
 * `unsavedIds`, not added by the server yet, offers nothing to change.
 */
export const FriendWishDetail = <Wish extends CardWish>({
  detail,
  renderMore,
  noteLabel,
  target,
  unsavedIds = NONE_UNSAVED,
  wishes,
}: {
  readonly detail: WishDetailState;
  readonly renderMore?: (wish: Wish, unsaved: boolean) => ReactNode;
  readonly noteLabel: (wish: Wish) => string;
  readonly target: FriendWishlistTarget;
  readonly unsavedIds?: ReadonlySet<string>;
  readonly wishes: readonly Wish[];
}) => {
  const { open, wish } = useShownWish(wishes, detail.openId);
  const reservationDialog = useResponsiveDialogController();
  const copyOn = useFeatureFlag("copy-wish");
  const copyDialog = useResponsiveDialogController<CopiedWish>();
  const { cancel, save } = useSaveReservation(target);
  const unsaved = wish !== undefined && unsavedIds.has(wish.id);

  const close = () => {
    detail.onOpenChange(null);
  };

  const reservation = wish?.reservation ?? null;

  return (
    <>
      <WishDetail
        currency={target.currency}
        noteLabel={noteLabel}
        onClose={close}
        open={open}
        wish={wish}
      >
        {wish !== undefined && (
          <>
            {reservation !== null && (
              <ReservationBox
                currency={target.currency}
                reservation={reservation}
                target={target}
                wishId={wish.id}
              />
            )}
            <WishDetailActions>
              {reservation === null && (
                <WriteButton
                  disabled={unsaved}
                  onClick={async () => {
                    await reservationDialog.open();
                  }}
                  size="lg"
                >
                  {m.friends_wish_reserve()}
                </WriteButton>
              )}
              {wish.url !== null && (
                <WishLinkButton primary={reservation !== null} url={wish.url} />
              )}
              {reservation?.isMine === true && (
                <>
                  <WriteButton
                    disabled={unsaved}
                    onClick={async () => {
                      await reservationDialog.open();
                    }}
                    size="lg"
                    variant="secondary"
                  >
                    {m.friends_wish_edit_comment()}
                  </WriteButton>
                  <PurchasePriceActions
                    target={target}
                    unsaved={unsaved}
                    wish={wish}
                  />
                  <WriteButton
                    className="text-destructive hover:text-destructive"
                    disabled={unsaved}
                    onClick={() => {
                      cancel(wish.id).catch(reportError);
                    }}
                    size="lg"
                    variant="ghost"
                  >
                    {m.friends_wish_cancel()}
                  </WriteButton>
                </>
              )}
              <ContributionActions
                target={target}
                unsaved={unsaved}
                wish={wish}
              />
              <CopyWishButton
                controller={copyOn ? copyDialog : undefined}
                disabled={unsaved}
                wish={wish}
              />
              {renderMore?.(wish, unsaved)}
            </WishDetailActions>
          </>
        )}
      </WishDetail>
      <ReservationDialog
        controller={reservationDialog}
        currency={target.currency}
        ownerName={target.ownerName}
        save={save}
        wish={wish}
      />
      <CopyWishDialog
        controller={copyDialog}
        description={m.friends_wish_copy_description({
          name: target.ownerName,
        })}
        none={m.friends_wish_copy_none()}
        wishlist={{ currency: target.currency, id: null }}
      />
    </>
  );
};
