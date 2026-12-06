import { RiCloseLine, RiMoreLine, RiPencilLine } from "@remixicon/react";
import { useId } from "react";
import type { ReactNode } from "react";

import type { FriendWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { m } from "@zenvie/i18n/messages";
import { Badge } from "@zenvie/ui/badge";
import { Button } from "@zenvie/ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@zenvie/ui/menu";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useCancelReservation } from "#/modules/friends/friend-wishes.ts";
import { ReservationDialog } from "#/modules/friends/reservation-dialog.tsx";
import { UpdatedSinceReserved } from "#/modules/reserved/updated-since-reserved.tsx";
import { WishCardBody } from "#/modules/wishlists/wish-card-body.tsx";

type CardWish = Omit<FriendWish, "brand">;

const reservedBy = (reservation: NonNullable<FriendWish["reservation"]>) =>
  reservation.isMine
    ? m.friends_wish_reserved_by_you()
    : m.friends_wish_reserved_by({ name: reservation.reserver.displayName });

const CommentTrigger = ({ comment }: { readonly comment: string | null }) => {
  const commentId = useId();

  return (
    <MenuTrigger
      render={
        <button
          aria-describedby={comment === null ? undefined : commentId}
          aria-label={m.friends_wish_reservation_menu()}
          className="bg-muted hover:bg-muted/70 active:bg-muted/50 focus-visible:ring-ring/50 hit-area relative z-10 mt-2 flex w-full items-start gap-1 rounded-lg px-2 py-1.5 text-left text-xs transition-colors outline-none focus-visible:ring-3"
          type="button"
        />
      }
    >
      {comment === null ? (
        <span className="text-muted-foreground min-w-0 flex-1">
          {m.friends_wish_reservation_menu()}
        </span>
      ) : (
        <span className="min-w-0 flex-1 break-words" id={commentId}>
          {comment}
        </span>
      )}
      <RiMoreLine aria-hidden className="text-muted-foreground size-4" />
    </MenuTrigger>
  );
};

/**
 * My own Reservation's comment, the whole box the trigger of a menu to edit
 * it or cancel the Reservation. Refused because the page is out of date, the
 * Wishlist is read again.
 */
const MyReservation = ({
  comment,
  ownerName,
  wish,
}: {
  readonly comment: string | null;
  readonly ownerName: string;
  readonly wish: CardWish;
}) => {
  // The item opens the dialog, rendered outside the menu, through its
  // controller (ui-sdk: "Opening from a Menu Item").
  const edit = useResponsiveDialogController();

  const cancel = useCancelReservation();

  return (
    <>
      <Menu>
        <CommentTrigger comment={comment} />
        <MenuContent>
          <MenuItem onSelect={async () => await edit.open()}>
            <RiPencilLine aria-hidden />
            {m.friends_wish_edit_comment()}
          </MenuItem>
          <MenuItem
            destructive
            disabled={cancel.isPending}
            onSelect={() => {
              cancel.mutate({ params: { id: wish.id } });
            }}
          >
            <RiCloseLine aria-hidden />
            {m.friends_wish_cancel()}
          </MenuItem>
        </MenuContent>
      </Menu>
      <ReservationDialog controller={edit} ownerName={ownerName} wish={wish} />
    </>
  );
};

const ReservationBadge = ({
  reservation,
}: {
  readonly reservation: NonNullable<FriendWish["reservation"]>;
}) => (
  <Badge
    className="not-data-[variant=default]:bg-card pointer-events-none absolute top-2 left-2 max-w-[calc(100%-1rem)] shadow-sm"
    variant={reservation.isMine ? "default" : "outline"}
  >
    <span className="truncate">{reservedBy(reservation)}</span>
  </Badge>
);

const ReservationComment = ({
  ownerName,
  reservation,
  wish,
}: {
  readonly ownerName: string;
  readonly reservation: NonNullable<FriendWish["reservation"]>;
  readonly wish: CardWish;
}) => {
  if (reservation.isMine) {
    return (
      <>
        {reservation.updatedSinceReserved && (
          <span className="mt-2">
            <UpdatedSinceReserved />
          </span>
        )}
        <MyReservation
          comment={reservation.comment}
          ownerName={ownerName}
          wish={wish}
        />
      </>
    );
  }

  return (
    reservation.comment !== null && (
      <span className="bg-muted text-muted-foreground mt-2 rounded-lg px-2 py-1.5 text-xs break-words">
        {reservation.comment}
      </span>
    )
  );
};

const ReserveButton = ({
  ownerName,
  wish,
}: {
  readonly ownerName: string;
  readonly wish: CardWish;
}) => {
  const dialog = useResponsiveDialogController();

  return (
    <div className="relative z-10 px-3 pb-3">
      <Button
        className="w-full"
        onClick={async () => {
          await dialog.open();
        }}
        size="sm"
        variant="secondary"
      >
        {m.friends_wish_reserve()}
      </Button>
      <ReservationDialog
        controller={dialog}
        ownerName={ownerName}
        wish={wish}
      />
    </div>
  );
};

export const FriendWishCard = ({
  actions,
  byline,
  currency,
  ownerName,
  wish,
}: {
  readonly actions?: ReactNode;
  readonly byline?: ReactNode;
  readonly currency: string;
  readonly ownerName: string;
  readonly wish: CardWish;
}) => {
  const titleId = useId();

  return (
    <li>
      <article
        aria-labelledby={titleId}
        className="bg-card has-[a:hover]:border-foreground/20 has-[a:focus-visible]:border-ring has-[a:focus-visible]:ring-ring/30 relative flex h-full flex-col overflow-hidden rounded-2xl border transition duration-150 ease-out has-[a:active]:scale-98 has-[a:focus-visible]:ring-3"
      >
        <WishCardBody
          currency={currency}
          linkable
          titleId={titleId}
          wish={wish}
        >
          {byline}
          {wish.reservation !== null && (
            <ReservationComment
              ownerName={ownerName}
              reservation={wish.reservation}
              wish={wish}
            />
          )}
        </WishCardBody>
        {wish.reservation !== null && (
          <ReservationBadge reservation={wish.reservation} />
        )}
        {actions}
        {wish.reservation === null && (
          <ReserveButton ownerName={ownerName} wish={wish} />
        )}
      </article>
    </li>
  );
};
