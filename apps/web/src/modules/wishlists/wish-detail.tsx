import { RiArrowRightUpLine } from "@remixicon/react";
import { useEffect, useEffectEvent, useState } from "react";
import type { ReactNode } from "react";

import { formatPrice } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";
import { AnchorButton } from "@zenvie/ui/anchor-button";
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
 * The detail moved to the id the server gave its Wish, when `savedIdOf`
 * knows one: a Wish opened before the server added it stays open.
 */
export const useFollowSavedWish = (
  detail: WishDetailState,
  savedIdOf: (id: string) => string | undefined
) => {
  const savedId = detail.openId === null ? undefined : savedIdOf(detail.openId);

  const follow = useEffectEvent((id: string) => {
    detail.onOpenChange(id);
  });

  useEffect(() => {
    if (savedId !== undefined) {
      follow(savedId);
    }
  }, [savedId]);

  return savedId === undefined ? detail : { ...detail, openId: savedId };
};

/**
 * Closes the detail when its Wish is not among the page's `wishes` once they
 * have loaded: deleted, archived, or a stale link. The page's URL is cleaned
 * up with it, so the next detail opened adds a history entry again.
 */
export const useCloseUnknownWish = (
  detail: WishDetailState,
  wishes: readonly { readonly id: string }[] | undefined
) => {
  const { openId } = detail;

  const unknown =
    openId !== null &&
    wishes !== undefined &&
    !wishes.some(({ id }) => id === openId);

  const close = useEffectEvent(() => {
    detail.onOpenChange(null);
  });

  useEffect(() => {
    if (unknown) {
      close();
    }
  }, [unknown]);
};

/**
 * The Wish of `wishes` the detail shows, kept while it closes so it does not
 * empty as it slides out.
 */
export const useShownWish = <Wish extends { readonly id: string }>(
  wishes: readonly Wish[],
  openId: string | null
) => {
  const found =
    openId === null ? undefined : wishes.find(({ id }) => id === openId);

  const [shown, setShown] = useState(found);

  if (found !== undefined && found !== shown) {
    setShown(found);
  }

  return { open: found !== undefined, wish: found ?? shown };
};

export const WishLinkButton = ({
  primary,
  url,
}: {
  readonly primary: boolean;
  readonly url: string;
}) => (
  <AnchorButton
    href={url}
    rel="noopener noreferrer"
    size="lg"
    target="_blank"
    variant={primary ? "default" : "secondary"}
  >
    {m.wishes_detail_view_on({ domain: linkDomain(url) })}
    <RiArrowRightUpLine aria-hidden className="ml-1.5" />
  </AnchorButton>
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
 * Everything about a Wish, nothing cut short: its image, title, price and
 * note under `noteLabel`, then `children` (its Reservation and its actions).
 */
export const WishDetail = <Wish extends WishContent>({
  children,
  currency,
  noteLabel,
  onClose,
  open,
  wish,
}: {
  readonly children?: ReactNode;
  readonly currency: string;
  readonly noteLabel: (wish: Wish) => string;
  readonly onClose: () => void;
  readonly open: boolean;
  readonly wish: Wish | undefined;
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
          <WishImage large wish={wish} />
          <ResponsiveDialogHeader className="gap-2 text-left">
            <ResponsiveDialogTitle size="lg">
              {wish.title}
            </ResponsiveDialogTitle>
            {wish.price !== null && (
              <span className="text-base font-semibold tabular-nums">
                {formatPrice(wish.price, currency)}
              </span>
            )}
          </ResponsiveDialogHeader>
          {wish.note !== null && (
            <WishNote label={noteLabel(wish)} note={wish.note} />
          )}
          {children}
        </>
      )}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);

/**
 * The detail of one of the Owner's own Wishes, open while `detail` names one
 * of `wishes`: `children` draws what follows its note.
 */
export const OwnWishDetail = <
  Wish extends WishContent & { readonly id: string },
>({
  children,
  currency,
  detail,
  wishes,
}: {
  readonly children: (wish: Wish) => ReactNode;
  readonly currency: string;
  readonly detail: WishDetailState;
  readonly wishes: readonly Wish[];
}) => {
  const { open, wish } = useShownWish(wishes, detail.openId);

  return (
    <WishDetail
      currency={currency}
      noteLabel={() => m.wishes_detail_note()}
      onClose={() => {
        detail.onOpenChange(null);
      }}
      open={open}
      wish={wish}
    >
      {wish !== undefined && children(wish)}
    </WishDetail>
  );
};

export const WishDetailActions = ({
  children,
}: {
  readonly children: ReactNode;
}) => <div className="flex flex-col gap-2 empty:hidden">{children}</div>;
