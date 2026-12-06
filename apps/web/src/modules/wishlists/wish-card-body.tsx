import { RiLinkM } from "@remixicon/react";
import type { ReactNode } from "react";

import { formatPrice } from "@zenvie/i18n/format";

import { linkDomain } from "#/modules/wishlists/wish-display.ts";
import { WishImage } from "#/modules/wishlists/wish-image.tsx";

/** What every Wish card shows of a Wish, whoever reads it. */
interface WishContent {
  readonly imageUrl: string | null;
  readonly note: string | null;
  readonly price: number | null;
  readonly title: string;
  readonly url: string | null;
}

const linkClassName =
  "text-muted-foreground flex min-w-0 items-center gap-1 text-xs";

/** The link domain of a Wish: a link of its own when `linkable`, text otherwise. */
const WishLink = ({
  linkable,
  url,
}: {
  readonly linkable: boolean;
  readonly url: string;
}) => {
  const domain = (
    <>
      <RiLinkM aria-hidden className="size-3 shrink-0" />
      <span className="truncate">{linkDomain(url)}</span>
    </>
  );

  return linkable ? (
    <a
      className={`${linkClassName} hover:text-foreground underline-offset-4 outline-none after:absolute after:inset-0 hover:underline`}
      href={url}
      rel="noopener noreferrer"
      target="_blank"
    >
      {domain}
    </a>
  ) : (
    <span className={linkClassName}>{domain}</span>
  );
};

/**
 * Spans only, so it fits inside the button of a card that opens a menu. With
 * `linkable`, the link domain stretches over the card, so a tap anywhere opens
 * the link, except on an action raised above it (`relative z-10`).
 */
export const WishCardBody = ({
  children,
  currency,
  linkable,
  titleId,
  wish,
}: {
  readonly children?: ReactNode;
  readonly currency: string;
  readonly linkable: boolean;
  readonly titleId: string;
  readonly wish: WishContent;
}) => (
  <>
    <WishImage url={wish.imageUrl} />
    <span className="flex flex-1 flex-col gap-1 p-3">
      <span
        className="line-clamp-2 text-sm leading-snug font-medium break-words"
        id={titleId}
      >
        {wish.title}
      </span>
      {wish.note !== null && (
        <span className="text-muted-foreground line-clamp-1 text-xs break-words">
          {wish.note}
        </span>
      )}
      {(wish.price !== null || wish.url !== null) && (
        <span className="mt-auto flex min-w-0 flex-col gap-0.5 pt-2">
          {wish.price !== null && (
            <span className="font-heading text-sm font-semibold tabular-nums">
              {formatPrice(wish.price, currency)}
            </span>
          )}
          {wish.url !== null && <WishLink linkable={linkable} url={wish.url} />}
        </span>
      )}
      {children}
    </span>
  </>
);
