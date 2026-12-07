import { RiArrowRightUpLine } from "@remixicon/react";
import { useEffect, useEffectEvent, useState } from "react";
import type { ReactNode } from "react";

import { formatPrice } from "@zenvie/i18n/format";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";

import type { WishContent } from "#/modules/wishlists/wish-card-body.tsx";
import { linkDomain } from "#/modules/wishlists/wish-display.ts";
import { WishImage } from "#/modules/wishlists/wish-image.tsx";

/** Which Wish's detail is open: from the page's URL, so Back closes it. */
export interface WishDetailState {
  readonly openId: string | null;
  readonly onOpenChange: (id: string | null) => void;
}

/** The page's open Wish when it gives one, kept here otherwise (a test, the tour). */
export const useWishDetail = (state?: WishDetailState) => {
  const [openId, setOpenId] = useState<string | null>(null);

  return state ?? { onOpenChange: setOpenId, openId };
};

/**
 * The Wish of `wishes` the detail shows, kept while it closes so it does not
 * empty as it slides out. When the open Wish leaves `wishes` (deleted,
 * archived), the detail closes.
 */
export const useShownWish = <Wish extends { readonly id: string }>(
  wishes: readonly Wish[],
  detail: WishDetailState
) => {
  const { openId } = detail;

  const found =
    openId === null ? undefined : wishes.find(({ id }) => id === openId);

  const [shown, setShown] = useState(found);

  if (found !== undefined && found !== shown) {
    setShown(found);
  }

  const gone = openId !== null && shown?.id === openId && found === undefined;

  const close = useEffectEvent(() => {
    detail.onOpenChange(null);
  });

  useEffect(() => {
    if (gone) {
      close();
    }
  }, [gone]);

  return { open: found !== undefined, wish: found ?? shown };
};

const WishLinkChip = ({ url }: { readonly url: string }) => (
  <a
    className="bg-muted text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex min-w-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-3"
    href={url}
    rel="noopener noreferrer"
    target="_blank"
  >
    <span className="truncate">{linkDomain(url)}</span>
    <RiArrowRightUpLine aria-hidden className="size-3.5 shrink-0" />
  </a>
);

const WishNote = ({
  label,
  note,
}: {
  readonly label: string;
  readonly note: string;
}) => (
  <div className="bg-muted/60 flex flex-col gap-1 rounded-lg px-4 py-3">
    <span className="text-muted-foreground text-xs font-medium">{label}</span>
    <p className="text-sm leading-normal break-words whitespace-pre-line">
      {note}
    </p>
  </div>
);

/**
 * Everything about a Wish, nothing cut short: its image, title, price, link
 * and note, then `children` (its Reservation and its actions).
 */
export const WishDetail = ({
  children,
  currency,
  noteLabel,
  onClose,
  open,
  wish,
}: {
  readonly children?: ReactNode;
  readonly currency: string;
  readonly noteLabel: string;
  readonly onClose: () => void;
  readonly open: boolean;
  readonly wish: WishContent | undefined;
}) => (
  <ResponsiveDialog
    onOpenChange={(isOpen) => {
      if (!isOpen) {
        onClose();
      }
    }}
    open={open}
  >
    <ResponsiveDialogContent className="gap-5">
      {wish !== undefined && (
        <>
          <WishImage large url={wish.imageUrl} />
          <ResponsiveDialogHeader className="gap-2 text-left">
            <ResponsiveDialogTitle className="font-heading text-xl leading-snug font-bold tracking-tight break-words">
              {wish.title}
            </ResponsiveDialogTitle>
            {(wish.price !== null || wish.url !== null) && (
              <div className="flex min-w-0 items-center gap-2.5">
                {wish.price !== null && (
                  <span className="text-base font-semibold tabular-nums">
                    {formatPrice(wish.price, currency)}
                  </span>
                )}
                {wish.url !== null && <WishLinkChip url={wish.url} />}
              </div>
            )}
          </ResponsiveDialogHeader>
          {wish.note !== null && (
            <WishNote label={noteLabel} note={wish.note} />
          )}
          {children}
        </>
      )}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);

export const WishDetailActions = ({
  children,
}: {
  readonly children: ReactNode;
}) => <div className="flex flex-col gap-2 empty:hidden">{children}</div>;
