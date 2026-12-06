import {
  RiBookmarkLine,
  RiGiftLine,
  RiGroupLine,
  RiNotification3Line,
  RiUserLine,
} from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";

/** `under`: where the pages under a tab live, which keep it current (`/` is above every page). */
export const PAGE_TABS = [
  {
    icon: RiGiftLine,
    label: m.app_tab_my_wishlists,
    to: "/",
    under: "/wishlists",
  },
  {
    icon: RiGroupLine,
    label: m.app_tab_friends,
    to: "/friends",
    under: "/friends",
  },
  {
    icon: RiBookmarkLine,
    label: m.app_tab_reserved,
    to: "/reserved",
    under: "/reserved",
  },
] as const;

/** On a phone only: from `md`, the top bar's bell leads here. */
export const NOTIFICATIONS_TAB = {
  icon: RiNotification3Line,
  label: m.app_tab_notifications,
  to: "/notifications",
  under: "/notifications",
} as const;

/** On a phone only: from `md`, the avatar menu leads here. */
export const ACCOUNT_TAB = {
  icon: RiUserLine,
  label: m.app_tab_account,
  to: "/account",
  under: "/account",
} as const;

type Tab =
  | (typeof PAGE_TABS)[number]
  | typeof NOTIFICATIONS_TAB
  | typeof ACCOUNT_TAB;

export const isOnTab = (
  tab: Pick<Tab, "to" | "under">,
  pathname: string
): boolean => pathname === tab.to || pathname.startsWith(`${tab.under}/`);
