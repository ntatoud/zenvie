import { RiGroupLine } from "@remixicon/react";

import type { FriendWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { formatPrice } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { ContributionDialog } from "#/modules/friends/contribution-dialog.tsx";
import type {
  ContributedWish,
  SaveContribution,
} from "#/modules/friends/contribution-dialog.tsx";
import { useContributionsOn } from "#/modules/friends/contributions-on.ts";
import {
  useContributionChanges,
  useReservationChanges,
} from "#/modules/friends/friend-wish-changes.ts";
import type { FriendWishlistTarget } from "#/modules/friends/friend-wish-changes.ts";
import {
  LeftToCoverLine,
  PurchasePriceLine,
  roomForMine,
} from "#/modules/friends/purchase-price.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";
import { WriteSwitch } from "#/modules/offline/write-switch.tsx";

type Reservation = NonNullable<FriendWish["reservation"]>;

type Contribution = Reservation["contributions"][number];

const ContributionRow = ({
  contribution,
  currency,
}: {
  readonly contribution: Contribution;
  readonly currency: string;
}) => (
  <li className="flex flex-col gap-0.5">
    <span className="flex items-baseline justify-between gap-3 text-sm">
      <span className="min-w-0 truncate font-medium">
        {contribution.isMine
          ? m.friends_contribution_by_you()
          : contribution.contributor.displayName}
      </span>
      {contribution.amount !== null && (
        <span className="shrink-0 tabular-nums">
          {formatPrice(contribution.amount, currency)}
        </span>
      )}
    </span>
    {contribution.comment !== null && (
      <p className="text-muted-foreground text-sm leading-normal break-words whitespace-pre-line">
        {contribution.comment}
      </p>
    )}
  </li>
);

const SharingSwitch = ({
  reservation,
  target,
  wishId,
}: {
  readonly reservation: Reservation;
  readonly target: FriendWishlistTarget;
  readonly wishId: string;
}) => {
  const { setSharing } = useReservationChanges(target);

  return (
    <label className="flex items-center justify-between gap-4 text-sm">
      {m.friends_wish_sharing_label()}
      <WriteSwitch
        checked={reservation.openToSharing}
        onCheckedChange={(next) => {
          setSharing(wishId, next).catch(reportError);
        }}
      />
    </label>
  );
};

const SharingLine = ({
  reservation,
  target,
  wishId,
}: {
  readonly reservation: Reservation;
  readonly target: FriendWishlistTarget;
  readonly wishId: string;
}) => {
  if (reservation.isMine) {
    return (
      <SharingSwitch
        reservation={reservation}
        target={target}
        wishId={wishId}
      />
    );
  }

  if (!reservation.openToSharing) {
    return null;
  }

  return (
    <span className="flex items-center gap-1.5 text-sm">
      <RiGroupLine aria-hidden className="size-4 shrink-0" />
      {m.friends_wish_open_to_sharing()}
    </span>
  );
};

/**
 * The sharing of a Reservation, its Contributions and, with a Purchase price,
 * what is left to cover, in the Wish's detail: its reserver opens or closes
 * it, others see whether it is open. Nothing while the Contributions flag is
 * off.
 */
export const ReservationSharing = ({
  currency,
  reservation,
  target,
  wishId,
}: {
  readonly currency: string;
  readonly reservation: Reservation;
  readonly target: FriendWishlistTarget;
  readonly wishId: string;
}) => {
  const on = useContributionsOn();

  if (!on) {
    return null;
  }

  const { contributions, purchasePrice } = reservation;

  return (
    <>
      <SharingLine reservation={reservation} target={target} wishId={wishId} />
      {(contributions.length > 0 || purchasePrice !== null) && (
        <div className="bg-background/60 flex flex-col gap-2 rounded-md px-3 py-2">
          {purchasePrice !== null && (
            <PurchasePriceLine
              currency={currency}
              purchasePrice={purchasePrice}
            />
          )}
          {contributions.length > 0 && (
            <>
              <span className="text-xs opacity-75">
                {m.friends_contributions_title()}
              </span>
              <ul className="flex flex-col gap-2">
                {contributions.map((contribution) => (
                  <ContributionRow
                    contribution={contribution}
                    currency={currency}
                    key={contribution.contributor.id}
                  />
                ))}
              </ul>
            </>
          )}
          <LeftToCoverLine currency={currency} reservation={reservation} />
        </div>
      )}
    </>
  );
};

type ContributableWish = Pick<FriendWish, "id" | "reservation" | "title">;

const contributedWish = (
  on: boolean,
  { id, reservation, title }: ContributableWish
) => {
  if (!on || reservation === null || reservation.isMine) {
    return null;
  }

  const mine =
    reservation.contributions.find((contribution) => contribution.isMine) ??
    null;

  if (mine === null && !reservation.openToSharing) {
    return null;
  }

  return {
    id,
    mine,
    reserverName: reservation.reserver.displayName,
    room: roomForMine(reservation),
    title,
  } satisfies ContributedWish;
};

/**
 * My actions on another Friend's Reservation of `wish`: contribute while it
 * is open to sharing, then change or withdraw my Contribution, even once it
 * closed. Nothing while the Contributions flag is off.
 */
export const ContributionActions = ({
  target,
  unsaved,
  wish,
}: {
  readonly target: FriendWishlistTarget;
  readonly unsaved: boolean;
  readonly wish: ContributableWish;
}) => {
  const on = useContributionsOn();
  const dialog = useResponsiveDialogController();
  const changes = useContributionChanges(target);
  const contributed = contributedWish(on, wish);

  const save: SaveContribution = async (saved, values) => {
    await (saved.mine === null
      ? changes.add(saved.id, values)
      : changes.edit(saved.id, values));
  };

  const open = async () => {
    await dialog.open();
  };

  const mine = contributed?.mine ?? null;
  const canAdd = contributed !== null && mine === null;

  return (
    <>
      {canAdd && (
        <WriteButton disabled={unsaved} onClick={open} size="lg">
          {m.friends_contribution_add()}
        </WriteButton>
      )}
      {mine !== null && (
        <>
          <WriteButton
            disabled={unsaved}
            onClick={open}
            size="lg"
            variant="secondary"
          >
            {m.friends_contribution_edit()}
          </WriteButton>
          <WriteButton
            className="text-destructive hover:text-destructive"
            disabled={unsaved}
            onClick={() => {
              changes.withdraw(wish.id).catch(reportError);
            }}
            size="lg"
            variant="ghost"
          >
            {m.friends_contribution_withdraw()}
          </WriteButton>
        </>
      )}
      <ContributionDialog
        controller={dialog}
        currency={target.currency}
        save={save}
        wish={contributed}
      />
    </>
  );
};
