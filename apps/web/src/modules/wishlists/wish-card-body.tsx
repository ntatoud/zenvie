import { RiArrowRightUpLine } from "@remixicon/react";
import { Fragment, useId } from "react";
import type { ReactNode } from "react";

import { formatPrice } from "@zenvie/i18n/format";

import { linkDomain } from "#/modules/wishlists/wish-display.ts";
import { WishGridDecoration } from "#/modules/wishlists/wish-grid-decoration.tsx";
import { WishImage } from "#/modules/wishlists/wish-image.tsx";

export interface WishContent {
  readonly id: string;
  readonly imageUrl: string | null;
  readonly note: string | null;
  readonly pictureUrl: string | null;
  readonly price: number | null;
  readonly title: string;
  readonly url: string | null;
}

/** The grid of Wish cards: two columns, a wide card's gap filled by the next short one. */
export const wishGridClassName =
  "grid grid-flow-dense grid-cols-2 gap-2.5 sm:gap-3";

export const wishCardClassName =
  "group/wish bg-muted/70 relative flex h-full min-h-32 flex-col gap-3 rounded-2xl p-3.5 text-left transition duration-200 ease-out";

const WIDE_TITLE = 28;
const WIDE_NOTE = 60;

const isWide = (wish: WishContent) =>
  wish.pictureUrl !== null ||
  wish.imageUrl !== null ||
  wish.title.length > WIDE_TITLE ||
  (wish.note?.length ?? 0) > WIDE_NOTE;

const WishMeta = ({
  currency,
  wish,
}: {
  readonly currency: string;
  readonly wish: WishContent;
}) =>
  (wish.price !== null || wish.url !== null) && (
    <span className="flex min-w-0 items-center gap-2">
      {wish.price !== null && (
        <span className="text-sm font-semibold tabular-nums">
          {formatPrice(wish.price, currency)}
        </span>
      )}
      {wish.url !== null && (
        <span className="text-muted-foreground flex min-w-0 items-center gap-0.5 text-xs">
          <span className="truncate">{linkDomain(wish.url)}</span>
          <RiArrowRightUpLine aria-hidden className="size-3.5 shrink-0" />
        </span>
      )}
    </span>
  );

/**
 * A Wish as a card of the grid: its title opens its detail, its tap area
 * stretched over the card, under anything raised above it (`relative z-10`)
 * in `footer`. `byline` goes under its note.
 */
export const WishCard = ({
  byline,
  currency,
  footer,
  onOpen,
  wish,
}: {
  readonly byline?: ReactNode;
  readonly currency: string;
  readonly footer?: ReactNode;
  readonly onOpen?: () => void;
  readonly wish: WishContent;
}) => {
  const titleId = useId();

  return (
    <li className={isWide(wish) ? "col-span-2" : undefined}>
      <article
        aria-labelledby={titleId}
        className={`${wishCardClassName} has-[[data-card-open]:hover]:bg-muted has-[[data-card-open]:focus-visible]:ring-ring/50 has-[[data-card-open]:active]:scale-98 has-[[data-card-open]:focus-visible]:ring-3`}
      >
        <span className="flex items-start gap-3">
          <WishImage wish={wish} />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <button
              aria-haspopup="dialog"
              className="cursor-pointer text-left text-sm leading-snug font-semibold outline-none select-none after:absolute after:inset-0 after:rounded-2xl"
              data-card-open=""
              id={titleId}
              onClick={onOpen}
              type="button"
            >
              <span className="line-clamp-2 break-words">{wish.title}</span>
            </button>
            {wish.note !== null && (
              <span className="text-muted-foreground line-clamp-3 text-xs leading-normal break-words">
                {wish.note}
              </span>
            )}
            {byline}
            <span className="mt-1.5 empty:hidden">
              <WishMeta currency={currency} wish={wish} />
            </span>
          </span>
        </span>
        {footer !== undefined && (
          <span className="mt-auto flex flex-col gap-2">{footer}</span>
        )}
      </article>
    </li>
  );
};

const leavesEmptyCell = (wishes: readonly WishContent[]) =>
  wishes.filter((wish) => !isWide(wish)).length % 2 === 1;

/**
 * An odd count of short cards leaves one cell empty, anywhere in the grid: the
 * decoration comes last and `grid-flow-dense` places it back in that cell.
 */
export const WishGrid = <Wish extends WishContent>({
  children,
  onOpen,
  wishes,
}: {
  readonly children: (wish: Wish, open: () => void) => ReactNode;
  readonly onOpen: (id: string) => void;
  readonly wishes: readonly Wish[];
}) => (
  <ul className={wishGridClassName}>
    {wishes.map((wish) => (
      <Fragment key={wish.id}>
        {children(wish, () => {
          onOpen(wish.id);
        })}
      </Fragment>
    ))}
    {leavesEmptyCell(wishes) && <WishGridDecoration />}
  </ul>
);
