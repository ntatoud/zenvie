import type { User } from "@zenvie/contracts/auth/current-user";
import { m } from "@zenvie/i18n/messages";

import { SlidingTabs } from "#/modules/app/sliding-tabs.tsx";
import {
  ACCOUNT_TAB,
  NOTIFICATIONS_TAB,
  PAGE_TABS,
} from "#/modules/app/tabs.ts";
import { UserMark } from "#/modules/app/user-mark.tsx";
import { UnreadBadge } from "#/modules/notifications/unread-badge.tsx";
import { useUnreadCount } from "#/modules/notifications/unread-count.ts";

/**
 * The track, not the `<nav>`, takes the view transition's name: a name makes
 * its element a backdrop root, and the track's blur would see only the empty
 * `<nav>`. A picture cannot take the current tab's colour, so a ring marks it.
 */
export const TabBar = ({ user }: { readonly user: typeof User.Type }) => {
  const unread = useUnreadCount();

  return (
    <nav
      aria-label={m.app_tabs_navigation()}
      className="pb-safe-4 px-safe-3 pointer-events-none fixed inset-x-0 bottom-0 z-10 md:hidden"
    >
      <SlidingTabs
        className="bg-background/80 shadow-tab-bar h-tab-bar view-transition-tab-bar pointer-events-auto border backdrop-blur-xl backdrop-saturate-150"
        iconsOnly
        tabClassName="px-1 [&_svg]:size-6"
        tabs={[
          ...PAGE_TABS,
          {
            ...NOTIFICATIONS_TAB,
            badge: (
              <UnreadBadge
                className="top-1/2 left-1/2 -mt-4 ml-1"
                count={unread}
              />
            ),
          },
          {
            ...ACCOUNT_TAB,
            mark: (
              <UserMark
                className="group-aria-[current=page]:ring-primary-foreground size-7 transition-shadow duration-200 group-aria-[current=page]:ring-2"
                pictureHash={user.pictureHash}
                userId={user.id}
              />
            ),
          },
        ]}
      />
    </nav>
  );
};
