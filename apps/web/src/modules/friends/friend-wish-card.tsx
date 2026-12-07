import { RiCheckLine } from "@remixicon/react";
import type { ReactNode } from "react";

import type { FriendWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import { Badge } from "@zenvie/ui/badge";
import { Button, buttonVariants } from "@zenvie/ui/button";
import {
  ResponsiveDialogTrigger,
  useResponsiveDialogController,
} from "@zenvie/ui/responsive-dialog";

import { useCancelReservation } from "#/modules/friends/friend-wishes.ts";
import { ReservationDialog } from "#/modules/friends/reservation-dialog.tsx";
import { UpdatedSinceReserved } from "#/modules/reserved/updated-since-reserved.tsx";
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

const ReserveButton = ({
  ownerName,
  wish,
}: {
  readonly ownerName: string;
  readonly wish: CardWish;
}) => {
  const dialog = useResponsiveDialogController();

  return (
    <>
      <Button
        className="shadow-action relative z-10 w-full font-semibold"
        onClick={async () => {
          await dialog.open();
        }}
        size="sm"
      >
        {m.friends_wish_reserve()}
      </Button>
      <ReservationDialog
        controller={dialog}
        ownerName={ownerName}
        wish={wish}
      />
    </>
  );
};

const ReservedPill = ({
  reservation,
}: {
  readonly reservation: Reservation;
}) => (
  <Badge
    className={`h-auto min-h-8 w-full min-w-0 gap-1.5 rounded-2xl px-3 py-1.5 text-center leading-tight font-semibold whitespace-normal ${reservation.isMine ? "" : "bg-background text-muted-foreground"}`}
    variant={reservation.isMine ? "secondary" : "outline"}
  >
    {reservation.isMine && <RiCheckLine aria-hidden />}
    <span className="break-words">{reservedBy(reservation)}</span>
  </Badge>
);

const CardReservation = ({
  ownerName,
  wish,
}: {
  readonly ownerName: string;
  readonly wish: CardWish;
}) => {
  const { reservation } = wish;

  if (reservation === null) {
    return <ReserveButton ownerName={ownerName} wish={wish} />;
  }

  return (
    <>
      {reservation.isMine && reservation.updatedSinceReserved && (
        <UpdatedSinceReserved />
      )}
      <ReservedPill reservation={reservation} />
    </>
  );
};

export const FriendWishCard = ({
  byline,
  currency,
  onOpen,
  ownerName,
  wish,
}: {
  readonly byline?: ReactNode;
  readonly currency: string;
  readonly onOpen?: () => void;
  readonly ownerName: string;
  readonly wish: CardWish;
}) => (
  <WishCard
    byline={byline}
    currency={currency}
    footer={<CardReservation ownerName={ownerName} wish={wish} />}
    onOpen={onOpen}
    wish={wish}
  />
);

const ReservationBox = ({
  reservation,
}: {
  readonly reservation: Reservation;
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
  </div>
);

/**
 * The detail of the open Wish of a Friend's Wishlist: its Reservation, and
 * what I can do with it. Reserving or editing my comment opens its dialog
 * stacked on the detail; cancelling keeps the detail open, now unreserved.
 * `renderMore` adds the actions of a Secret Wish I added.
 */
export const FriendWishDetail = <Wish extends CardWish>({
  currency,
  detail,
  renderMore,
  noteLabel,
  ownerName,
  wishes,
}: {
  readonly currency: string;
  readonly detail: WishDetailState;
  readonly renderMore?: (wish: Wish) => ReactNode;
  readonly noteLabel: (wish: Wish) => string;
  readonly ownerName: string;
  readonly wishes: readonly Wish[];
}) => {
  const { open, wish } = useShownWish(wishes, detail.openId);
  const reservationDialog = useResponsiveDialogController();
  const cancel = useCancelReservation();

  const close = () => {
    detail.onOpenChange(null);
  };

  const reservation = wish?.reservation ?? null;

  return (
    <>
      <WishDetail
        currency={currency}
        noteLabel={noteLabel}
        onClose={close}
        open={open}
        wish={wish}
      >
        {wish !== undefined && (
          <>
            {reservation !== null && (
              <ReservationBox reservation={reservation} />
            )}
            <WishDetailActions>
              {reservation === null && (
                <ResponsiveDialogTrigger
                  className={buttonVariants({ size: "lg" })}
                  controller={reservationDialog}
                >
                  {m.friends_wish_reserve()}
                </ResponsiveDialogTrigger>
              )}
              {wish.url !== null && (
                <WishLinkButton primary={reservation !== null} url={wish.url} />
              )}
              {reservation?.isMine === true && (
                <>
                  <ResponsiveDialogTrigger
                    className={buttonVariants({
                      size: "lg",
                      variant: "secondary",
                    })}
                    controller={reservationDialog}
                  >
                    {m.friends_wish_edit_comment()}
                  </ResponsiveDialogTrigger>
                  <Button
                    className="text-destructive hover:text-destructive"
                    disabled={cancel.isPending}
                    onClick={() => {
                      cancel.mutate({ params: { id: wish.id } });
                    }}
                    size="lg"
                    variant="ghost"
                  >
                    {m.friends_wish_cancel()}
                  </Button>
                </>
              )}
              {renderMore?.(wish)}
            </WishDetailActions>
          </>
        )}
      </WishDetail>
      {wish !== undefined && (
        <ReservationDialog
          controller={reservationDialog}
          ownerName={ownerName}
          wish={wish}
        />
      )}
    </>
  );
};
