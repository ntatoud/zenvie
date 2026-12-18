import { RiAddLine } from "@remixicon/react";

import type { Wishlist } from "@zenvie/contracts/wishlists/wishlist";
import { m } from "@zenvie/i18n/messages";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@zenvie/ui/tabs";

import { WriteButton } from "#/modules/offline/write-button.tsx";
import { HistoryList } from "#/modules/wishlists/history-list.tsx";
import type { WishActions } from "#/modules/wishlists/wish-card.tsx";
import type { WishDetailState } from "#/modules/wishlists/wish-detail.tsx";
import { WishesList } from "#/modules/wishlists/wishes-list.tsx";

/**
 * My Wishlist's two tabs: its Wishes, with the floating button that adds one
 * on a phone, and its History of archived Wishes. A panel mounts only while
 * its tab is selected, so History loads when the Owner opens it.
 */
export const WishesSection = ({
  actions,
  detail,
  wishlist,
  onAdd,
}: {
  readonly actions: WishActions;
  readonly detail?: WishDetailState | undefined;
  readonly wishlist: Wishlist;
  readonly onAdd: () => Promise<void>;
}) => (
  <Tabs className="flex-1" defaultValue="wishes">
    <TabsList aria-label={m.wishes_tabs_label()}>
      <TabsTab value="wishes">{m.wishes_tab_wishes()}</TabsTab>
      <TabsTab value="history">{m.wishes_tab_history()}</TabsTab>
    </TabsList>
    <TabsPanel className="flex flex-1 flex-col gap-4" value="wishes">
      <WishesList
        actions={actions}
        detail={detail}
        onAdd={onAdd}
        wishlist={wishlist}
      />
      <WriteButton
        aria-label={m.wishes_add()}
        className="bottom-above-tab-bar right-safe-5 fixed z-20 size-14 md:hidden [&_svg:not([class*='size-'])]:size-6"
        elevation="floating"
        onClick={onAdd}
        size="icon-lg"
      >
        <RiAddLine aria-hidden />
      </WriteButton>
    </TabsPanel>
    <TabsPanel className="flex flex-1 flex-col gap-4" value="history">
      <HistoryList copy={actions.copy} wishlist={wishlist} />
    </TabsPanel>
  </Tabs>
);
