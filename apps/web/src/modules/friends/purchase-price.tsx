import type { FriendWish } from "@zenvie/contracts/wishlists/friend-wishlist";
import { formatPrice } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { useContributionsOn } from "#/modules/friends/contributions-on.ts";
import { useReservationChanges } from "#/modules/friends/friend-wish-changes.ts";
import type { FriendWishlistTarget } from "#/modules/friends/friend-wish-changes.ts";
import { PurchasePriceDialog } from "#/modules/friends/purchase-price-dialog.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";

type Reservation = NonNullable<FriendWish["reservation"]>;

type Priced = Pick<Reservation, "contributions" | "purchasePrice">;

const givenBy = (contributions: Priced["contributions"], skipMine = false) =>
  contributions
    .filter(({ isMine }) => !(skipMine && isMine))
    .reduce((total, { amount }) => total + (amount ?? 0), 0);

const leftToCover = ({ contributions, purchasePrice }: Priced) =>
  purchasePrice === null
    ? null
    : Math.max(0, purchasePrice - givenBy(contributions));

/**
 * The most my Contribution may be under the Purchase price: what the others
 * leave, or my amount as it stands when it is already above; `null` without
 * a Purchase price.
 */
export const roomForMine = ({ contributions, purchasePrice }: Priced) => {
  if (purchasePrice === null) {
    return null;
  }

  const mine = contributions.find(({ isMine }) => isMine)?.amount ?? null;
  const room = purchasePrice - givenBy(contributions, true);

  return mine === null ? room : Math.max(room, mine);
};

const AmountLine = ({
  amount,
  currency,
  label,
}: {
  readonly amount: number;
  readonly currency: string;
  readonly label: string;
}) => (
  <span className="flex items-baseline justify-between gap-3 text-sm">
    <span className="min-w-0 truncate font-medium">{label}</span>
    <span className="shrink-0 tabular-nums">
      {formatPrice(amount, currency)}
    </span>
  </span>
);

export const PurchasePriceLine = ({
  currency,
  purchasePrice,
}: {
  readonly currency: string;
  readonly purchasePrice: number;
}) => (
  <AmountLine
    amount={purchasePrice}
    currency={currency}
    label={m.friends_purchase_price_label()}
  />
);

export const LeftToCoverLine = ({
  currency,
  reservation,
}: {
  readonly currency: string;
  readonly reservation: Reservation;
}) => {
  const left = leftToCover(reservation);

  if (left === null) {
    return null;
  }

  const label = reservation.isMine
    ? m.friends_purchase_price_left_you()
    : m.friends_purchase_price_left({
        name: reservation.reserver.displayName,
      });

  return (
    <div className="border-foreground/10 border-t pt-2">
      <AmountLine amount={left} currency={currency} label={label} />
    </div>
  );
};

type PricedWish = Pick<FriendWish, "id" | "reservation" | "title">;

/**
 * My action on the Purchase price of my Reservation of `wish`: set it, or
 * change or clear it. Nothing while the Contributions flag is off.
 */
export const PurchasePriceActions = ({
  target,
  unsaved,
  wish,
}: {
  readonly target: FriendWishlistTarget;
  readonly unsaved: boolean;
  readonly wish: PricedWish;
}) => {
  const on = useContributionsOn();
  const dialog = useResponsiveDialogController();
  const { setPurchasePrice } = useReservationChanges(target);
  const { reservation } = wish;

  if (!on || reservation === null || !reservation.isMine) {
    return null;
  }

  return (
    <>
      <WriteButton
        disabled={unsaved}
        onClick={async () => {
          await dialog.open();
        }}
        size="lg"
        variant="secondary"
      >
        {reservation.purchasePrice === null
          ? m.friends_purchase_price_set()
          : m.friends_purchase_price_change()}
      </WriteButton>
      <PurchasePriceDialog
        controller={dialog}
        currency={target.currency}
        save={setPurchasePrice}
        wish={{
          id: wish.id,
          purchasePrice: reservation.purchasePrice,
          title: wish.title,
        }}
      />
    </>
  );
};
