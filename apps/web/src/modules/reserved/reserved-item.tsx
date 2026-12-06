import {
  RiCloseLine,
  RiListUnordered,
  RiMessage2Line,
  RiPencilLine,
} from "@remixicon/react";
import { useMutation } from "@tanstack/react-query";

import type {
  ReservedGroup,
  ReservedWish,
} from "@zenvie/contracts/wishlists/reserved";
import { formatPrice } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { Badge } from "@zenvie/ui/badge";
import { Button } from "@zenvie/ui/button";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { refetchingOnSettled, toastingFailure } from "#/lib/refetching.ts";
import {
  RESERVATION_KEYS,
  useCancelReservation,
} from "#/modules/friends/friend-wishes.ts";
import { ReservationDialog } from "#/modules/friends/reservation-dialog.tsx";
import { whyNotActive } from "#/modules/reserved/reserved-reasons.ts";
import { UpdatedSinceReserved } from "#/modules/reserved/updated-since-reserved.tsx";

type Owner = (typeof ReservedGroup.Type)["owner"];

type Reservation = typeof ReservedWish.Type;

/**
 * The title of the Wish, a link when it has one, whether it is a Secret Wish,
 * and its price.
 */
const Heading = ({ reservation }: { readonly reservation: Reservation }) => (
  <div className="flex items-baseline gap-2 text-sm">
    {reservation.url === null ? (
      <span className="min-w-0 flex-1 font-medium break-words">
        {reservation.title}
      </span>
    ) : (
      <a
        className="focus-visible:ring-ring/50 min-w-0 flex-1 rounded-sm font-medium break-words underline-offset-4 transition-colors outline-none hover:underline focus-visible:ring-3"
        href={reservation.url}
        rel="noopener noreferrer"
        target="_blank"
      >
        {reservation.title}
      </a>
    )}
    {reservation.secret && (
      <Badge className="self-center" variant="secondary">
        {m.reserved_secret_wish()}
      </Badge>
    )}
    {reservation.price !== null && (
      <span className="text-muted-foreground tabular-nums">
        {formatPrice(reservation.price, reservation.currency)}
      </span>
    )}
  </div>
);

/** The Wishlist the Wish is on. */
const WishlistName = ({ name }: { readonly name: string }) => (
  <p className="text-muted-foreground flex items-start gap-1 text-xs break-words">
    <RiListUnordered aria-hidden className="mt-0.5 size-3 shrink-0" />
    <span className="min-w-0">
      {m.reserved_on_wishlist({ wishlist: name })}
    </span>
  </p>
);

/** The Owner's note, my comment, and whether the Wish changed since. */
const Details = ({ reservation }: { readonly reservation: Reservation }) => (
  <>
    {reservation.note !== null && (
      <p className="text-muted-foreground line-clamp-2 text-xs break-words">
        {reservation.note}
      </p>
    )}
    {reservation.comment !== null && (
      <p className="text-muted-foreground flex items-start gap-1 text-xs break-words italic">
        <RiMessage2Line aria-hidden className="mt-0.5 size-3 shrink-0" />
        <span className="min-w-0">{reservation.comment}</span>
      </p>
    )}
    {reservation.updatedSinceReserved && <UpdatedSinceReserved />}
  </>
);

/** An active Reservation: Edit comment and Cancel. */
const ActiveItem = ({
  owner,
  reservation,
}: {
  readonly owner: Owner;
  readonly reservation: Reservation;
}) => {
  const edit = useResponsiveDialogController();

  const cancel = useCancelReservation();

  return (
    <li className="flex flex-col gap-1 p-3">
      <Heading reservation={reservation} />
      <WishlistName name={reservation.wishlistName} />
      <Details reservation={reservation} />
      <div className="mt-1 flex flex-wrap gap-2">
        <Button
          onClick={async () => {
            await edit.open();
          }}
          size="sm"
          variant="outline"
        >
          <RiPencilLine aria-hidden />
          {m.friends_wish_edit_comment()}
        </Button>
        <Button
          disabled={cancel.isPending}
          onClick={() => {
            cancel.mutate({ params: { id: reservation.wishId } });
          }}
          size="sm"
          variant="ghost"
        >
          {m.friends_wish_cancel()}
        </Button>
      </div>
      <ReservationDialog
        controller={edit}
        ownerName={owner.displayName}
        wish={{
          id: reservation.wishId,
          reservation: { comment: reservation.comment },
          title: reservation.title,
        }}
      />
    </li>
  );
};

/** An archived Wish: why, and no action until the Owner restores it. */
const ArchivedItem = ({
  reason,
  reservation,
}: {
  readonly reason: string;
  readonly reservation: Reservation;
}) => (
  <li className="flex flex-col gap-1 p-3">
    <Heading reservation={reservation} />
    <WishlistName name={reservation.wishlistName} />
    <p className="text-sm">{reason}</p>
    <Details reservation={reservation} />
  </li>
);

/** A deleted Wish or Wishlist, greyed out until I dismiss it. */
const DeletedItem = ({
  reason,
  reservation,
}: {
  readonly reason: string;
  readonly reservation: Reservation;
}) => {
  const dismiss = useMutation(
    api.wishlists.dismissReservation.mutationOptions({
      ...toastingFailure(m.reserved_dismiss_failed),
      // Done or not, the Reservation may have changed meanwhile.
      ...refetchingOnSettled(...RESERVATION_KEYS),
      onSuccess: () => {
        toast.success(m.reserved_dismissed_toast());
      },
    })
  );

  return (
    <li className="bg-muted/40 text-muted-foreground flex items-center gap-3 p-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm break-words">{reason}</p>
        {/* The reason of a deleted Wishlist already names it. */}
        {reservation.state._tag === "WishlistDeleted" ? (
          <p className="text-xs break-words">{reservation.title}</p>
        ) : (
          <WishlistName name={reservation.wishlistName} />
        )}
      </div>
      <Button
        aria-label={m.reserved_dismiss({ title: reservation.title })}
        disabled={dismiss.isPending}
        onClick={() => {
          dismiss.mutate({ params: { id: reservation.wishId } });
        }}
        size="icon-sm"
        variant="ghost"
      >
        <RiCloseLine aria-hidden />
      </Button>
    </li>
  );
};

/**
 * One of my Reservations in Reserved: active, with Edit comment and Cancel;
 * archived, with the Owner's reason; deleted, greyed out with Dismiss.
 */
export const ReservedItem = ({
  owner,
  reservation,
}: {
  readonly owner: Owner;
  readonly reservation: Reservation;
}) => {
  const reason = whyNotActive(reservation, owner);

  if (reason === null) {
    return <ActiveItem owner={owner} reservation={reservation} />;
  }

  if (reservation.state._tag === "Archived") {
    return <ArchivedItem reason={reason} reservation={reservation} />;
  }

  return <DeletedItem reason={reason} reservation={reservation} />;
};
