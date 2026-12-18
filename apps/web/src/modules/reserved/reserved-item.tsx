import {
  RiCloseLine,
  RiGroupLine,
  RiListUnordered,
  RiMessage2Line,
  RiPencilLine,
} from "@remixicon/react";
import type { ReactNode } from "react";

import type {
  ReservedGroup,
  ReservedWish,
} from "@zenvie/contracts/wishlists/reserved";
import { formatPrice } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { Badge } from "@zenvie/ui/badge";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { ContributionDialog } from "#/modules/friends/contribution-dialog.tsx";
import { ReservationDialog } from "#/modules/friends/reservation-dialog.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";
import { useReservedChanges } from "#/modules/reserved/reserved-changes.ts";
import { whyNotActive } from "#/modules/reserved/reserved-reasons.ts";
import { UpdatedSinceReserved } from "#/modules/reserved/updated-since-reserved.tsx";
import { WishImage } from "#/modules/wishlists/wish-image.tsx";

type Owner = (typeof ReservedGroup.Type)["owner"];

type Reservation = typeof ReservedWish.Type;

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

const WishlistName = ({ name }: { readonly name: string }) => (
  <p className="text-muted-foreground flex items-start gap-1 text-xs break-words">
    <RiListUnordered aria-hidden className="mt-0.5 size-3 shrink-0" />
    <span className="min-w-0">
      {m.reserved_on_wishlist({ wishlist: name })}
    </span>
  </p>
);

const Contributed = ({
  contribution,
  currency,
}: {
  readonly contribution: NonNullable<Reservation["contribution"]>;
  readonly currency: string;
}) => (
  <p className="flex items-start gap-1 text-xs break-words">
    <RiGroupLine aria-hidden className="mt-0.5 size-3 shrink-0" />
    <span className="min-w-0">
      {m.reserved_contribution({ name: contribution.reserver.displayName })}
      {contribution.amount !== null && (
        <span className="tabular-nums">
          {` · ${formatPrice(contribution.amount, currency)}`}
        </span>
      )}
    </span>
  </p>
);

const Details = ({ reservation }: { readonly reservation: Reservation }) => (
  <>
    {reservation.contribution !== null && (
      <Contributed
        contribution={reservation.contribution}
        currency={reservation.currency}
      />
    )}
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

const PicturedItem = ({
  children,
  reservation,
}: {
  readonly children: ReactNode;
  readonly reservation: Reservation;
}) => (
  <li className="flex gap-3 p-3">
    <WishImage wish={{ pictureUrl: reservation.pictureUrl }} />
    <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
  </li>
);

const ItemActions = ({
  edit,
  editLabel,
  remove,
  removeLabel,
  wishId,
}: {
  readonly edit: ResponsiveDialogController;
  readonly editLabel: string;
  readonly remove: (wishId: string) => Promise<void>;
  readonly removeLabel: string;
  readonly wishId: string;
}) => (
  <div className="mt-1 flex flex-wrap gap-2">
    <WriteButton
      onClick={async () => {
        await edit.open();
      }}
      size="sm"
      variant="outline"
    >
      <RiPencilLine aria-hidden />
      {editLabel}
    </WriteButton>
    <WriteButton
      onClick={() => {
        remove(wishId).catch(reportError);
      }}
      size="sm"
      variant="ghost"
    >
      {removeLabel}
    </WriteButton>
  </div>
);

const ContributionItem = ({
  contribution,
  reservation,
}: {
  readonly contribution: NonNullable<Reservation["contribution"]>;
  readonly reservation: Reservation;
}) => {
  const edit = useResponsiveDialogController();
  const { editMine, withdraw } = useReservedChanges();

  return (
    <PicturedItem reservation={reservation}>
      <Heading reservation={reservation} />
      <WishlistName name={reservation.wishlistName} />
      <Details reservation={reservation} />
      <ItemActions
        editLabel={m.friends_contribution_edit()}
        edit={edit}
        remove={withdraw}
        wishId={reservation.wishId}
        removeLabel={m.friends_contribution_withdraw()}
      />
      <ContributionDialog
        controller={edit}
        currency={reservation.currency}
        save={async (wish, values) => {
          await editMine(wish.id, values);
        }}
        wish={{
          id: reservation.wishId,
          mine: { amount: contribution.amount, comment: reservation.comment },
          reserverName: contribution.reserver.displayName,
          room: null,
          title: reservation.title,
        }}
      />
    </PicturedItem>
  );
};

const ActiveItem = ({
  owner,
  reservation,
}: {
  readonly owner: Owner;
  readonly reservation: Reservation;
}) => {
  const edit = useResponsiveDialogController();
  const { cancel, editComment } = useReservedChanges();

  return (
    <PicturedItem reservation={reservation}>
      <Heading reservation={reservation} />
      <WishlistName name={reservation.wishlistName} />
      <Details reservation={reservation} />
      <ItemActions
        editLabel={m.friends_wish_edit_comment()}
        edit={edit}
        remove={cancel}
        wishId={reservation.wishId}
        removeLabel={m.friends_wish_cancel()}
      />
      <ReservationDialog
        controller={edit}
        currency={reservation.currency}
        ownerName={owner.displayName}
        save={async (wish, comment) => {
          await editComment(wish.id, comment);
        }}
        wish={{
          id: reservation.wishId,
          reservation: { comment: reservation.comment },
          title: reservation.title,
        }}
      />
    </PicturedItem>
  );
};

const ArchivedItem = ({
  reason,
  reservation,
}: {
  readonly reason: string;
  readonly reservation: Reservation;
}) => (
  <PicturedItem reservation={reservation}>
    <Heading reservation={reservation} />
    <WishlistName name={reservation.wishlistName} />
    <p className="text-sm">{reason}</p>
    <Details reservation={reservation} />
  </PicturedItem>
);

const DeletedItem = ({
  reason,
  reservation,
}: {
  readonly reason: string;
  readonly reservation: Reservation;
}) => {
  const { dismiss, withdraw } = useReservedChanges();
  const remove = reservation.contribution === null ? dismiss : withdraw;

  return (
    <li className="bg-muted/40 text-muted-foreground flex items-center gap-3 p-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm break-words">{reason}</p>
        {reservation.state._tag === "WishlistDeleted" ? (
          <p className="text-xs break-words">{reservation.title}</p>
        ) : (
          <WishlistName name={reservation.wishlistName} />
        )}
      </div>
      <WriteButton
        aria-label={m.reserved_dismiss({ title: reservation.title })}
        onClick={() => {
          remove(reservation.wishId).catch(reportError);
        }}
        size="icon-sm"
        variant="ghost"
      >
        <RiCloseLine aria-hidden />
      </WriteButton>
    </li>
  );
};

export const ReservedItem = ({
  owner,
  reservation,
}: {
  readonly owner: Owner;
  readonly reservation: Reservation;
}) => {
  const reason = whyNotActive(reservation, owner);

  if (reason === null && reservation.contribution !== null) {
    return (
      <ContributionItem
        contribution={reservation.contribution}
        reservation={reservation}
      />
    );
  }

  if (reason === null) {
    return <ActiveItem owner={owner} reservation={reservation} />;
  }

  if (reservation.state._tag === "Archived") {
    return <ArchivedItem reason={reason} reservation={reservation} />;
  }

  return <DeletedItem reason={reason} reservation={reservation} />;
};
