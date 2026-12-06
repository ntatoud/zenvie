import {
  RiCalendarLine,
  RiCoinsLine,
  RiDeleteBinLine,
  RiGroupLine,
  RiMoreLine,
  RiPencilLine,
} from "@remixicon/react";

import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import { useAlertDialogController } from "@zenvie/ui/alert-dialog";
import { buttonVariants } from "@zenvie/ui/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@zenvie/ui/menu";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { AudienceDialog } from "#/modules/wishlists/audience-dialog.tsx";
import { CurrencyDialog } from "#/modules/wishlists/currency-dialog.tsx";
import { DeleteDialog } from "#/modules/wishlists/delete-dialog.tsx";
import { EventDateDialog } from "#/modules/wishlists/event-date-dialog.tsx";
import { RenameDialog } from "#/modules/wishlists/rename-dialog.tsx";

// From the edge of the 36px icon button to its 16px dots: the menu ends level with the dots, not the padding.
const DOTS_INSET = 10;

export const WishlistMenu = ({ wishlist }: { readonly wishlist: Wishlist }) => {
  // Each item opens its dialog, rendered outside the menu, through the
  // dialog's controller (ui-sdk: "Opening from a Menu Item").
  const rename = useResponsiveDialogController();
  const eventDate = useResponsiveDialogController();
  const currency = useResponsiveDialogController();
  const audience = useResponsiveDialogController();
  const remove = useAlertDialogController();

  return (
    <>
      <Menu>
        <MenuTrigger
          render={
            <button
              aria-label={m.wishlists_menu()}
              // On a phone the menu ends the header row: its dots, not the button's padding, line up with the
              // page's edge, and so does the menu. From `md`, Add a Wish comes after it.
              className={buttonVariants({
                className: "-mr-2.5 md:mr-0",
                size: "icon",
                variant: "ghost",
              })}
              type="button"
            />
          }
        >
          <RiMoreLine aria-hidden />
        </MenuTrigger>
        <MenuContent align="end" alignOffset={DOTS_INSET}>
          <MenuItem onSelect={async () => await rename.open()}>
            <RiPencilLine aria-hidden />
            {m.wishlists_rename()}
          </MenuItem>
          <MenuItem onSelect={async () => await eventDate.open()}>
            <RiCalendarLine aria-hidden />
            {m.wishlists_event_date()}
          </MenuItem>
          <MenuItem onSelect={async () => await currency.open()}>
            <RiCoinsLine aria-hidden />
            {m.wishlists_change_currency()}
          </MenuItem>
          <MenuItem onSelect={async () => await audience.open()}>
            <RiGroupLine aria-hidden />
            {m.wishlists_audience_label()}
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={async () => await remove.open()}>
            <RiDeleteBinLine aria-hidden />
            {m.wishlists_delete()}
          </MenuItem>
        </MenuContent>
      </Menu>
      <RenameDialog controller={rename} wishlist={wishlist} />
      <EventDateDialog controller={eventDate} wishlist={wishlist} />
      <CurrencyDialog controller={currency} wishlist={wishlist} />
      <AudienceDialog controller={audience} wishlist={wishlist} />
      <DeleteDialog controller={remove} wishlist={wishlist} />
    </>
  );
};
