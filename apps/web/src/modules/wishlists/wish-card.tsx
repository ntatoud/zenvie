import {
  RiArchiveLine,
  RiDeleteBinLine,
  RiExternalLinkLine,
  RiPencilLine,
} from "@remixicon/react";
import { useId } from "react";

import type { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { m } from "@zenvie/i18n/messages";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@zenvie/ui/menu";

import { WishCardBody } from "#/modules/wishlists/wish-card-body.tsx";

export interface WishActions {
  readonly archive: (wish: OwnedWish) => Promise<void>;
  readonly edit: (wish: OwnedWish) => Promise<void>;
  readonly remove: (wish: OwnedWish) => Promise<void>;
}

const WishCardTrigger = ({
  currency,
  wish,
}: {
  readonly currency: string;
  readonly wish: OwnedWish;
}) => {
  const titleId = useId();

  return (
    <MenuTrigger
      render={
        <button
          aria-labelledby={titleId}
          className="bg-card hover:border-foreground/20 focus-visible:border-ring focus-visible:ring-ring/30 flex h-full w-full flex-col overflow-hidden rounded-2xl border text-left transition duration-150 ease-out outline-none focus-visible:ring-3 active:scale-98"
          type="button"
        />
      }
    >
      <WishCardBody
        currency={currency}
        linkable={false}
        titleId={titleId}
        wish={wish}
      />
    </MenuTrigger>
  );
};

const OpenLinkItem = ({ url }: { readonly url: string }) => (
  <>
    <MenuItem
      render={
        <a
          aria-label={m.wishes_open_link()}
          href={url}
          rel="noopener noreferrer"
          target="_blank"
        />
      }
    >
      <RiExternalLinkLine aria-hidden />
      {m.wishes_open_link()}
    </MenuItem>
    <MenuSeparator />
  </>
);

export const WishCard = ({
  actions,
  currency,
  wish,
}: {
  readonly actions: WishActions;
  readonly currency: string;
  readonly wish: OwnedWish;
}) => (
  // The dialogs the items open are the Wishes', outside the menu (ui-sdk:
  // "Opening from a Menu Item"); each is told the Wish as its payload.
  <li>
    <Menu>
      <WishCardTrigger currency={currency} wish={wish} />
      <MenuContent>
        {wish.url !== null && <OpenLinkItem url={wish.url} />}
        <MenuItem
          onSelect={async () => {
            await actions.edit(wish);
          }}
        >
          <RiPencilLine aria-hidden />
          {m.wishes_edit()}
        </MenuItem>
        <MenuItem
          onSelect={async () => {
            await actions.archive(wish);
          }}
        >
          <RiArchiveLine aria-hidden />
          {m.wishes_archive()}
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          destructive
          onSelect={async () => {
            await actions.remove(wish);
          }}
        >
          <RiDeleteBinLine aria-hidden />
          {m.wishes_delete()}
        </MenuItem>
      </MenuContent>
    </Menu>
  </li>
);
