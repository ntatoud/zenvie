import { RiCircleLine, RiMoreLine, RiUserUnfollowLine } from "@remixicon/react";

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

import { FriendCirclesDialog } from "#/modules/friends/friend-circles-dialog.tsx";
import type { NamedFriend } from "#/modules/friends/named-friend.ts";
import { RemoveFriendDialog } from "#/modules/friends/remove-friend-dialog.tsx";
import { OnlineOnly } from "#/modules/offline/online-only.tsx";

const DOTS_INSET = 10;

export const FriendMenu = ({
  edge = false,
  friend,
  onRemoved,
}: {
  /** At the end of a row on the page's edge: the dots, not the button's padding, line up with the edge, and so does the menu. */
  readonly edge?: boolean;
  readonly friend: NamedFriend;
  readonly onRemoved?: (() => Promise<void>) | undefined;
}) => {
  const circles = useResponsiveDialogController();
  const remove = useAlertDialogController();

  return (
    <>
      <Menu>
        <OnlineOnly>
          {(disabled) => (
            <MenuTrigger
              render={
                <button
                  aria-label={m.friends_menu({ name: friend.displayName })}
                  className={buttonVariants({
                    className: edge ? "-mr-2.5" : undefined,
                    size: "icon",
                    variant: "ghost",
                  })}
                  disabled={disabled}
                  type="button"
                />
              }
            >
              <RiMoreLine aria-hidden />
            </MenuTrigger>
          )}
        </OnlineOnly>
        <MenuContent align="end" alignOffset={edge ? DOTS_INSET : 0}>
          <MenuItem onSelect={async () => await circles.open()}>
            <RiCircleLine aria-hidden />
            {m.friends_circles()}
          </MenuItem>
          <MenuSeparator />
          <MenuItem destructive onSelect={async () => await remove.open()}>
            <RiUserUnfollowLine aria-hidden />
            {m.friends_remove()}
          </MenuItem>
        </MenuContent>
      </Menu>
      <FriendCirclesDialog controller={circles} friend={friend} />
      <RemoveFriendDialog
        controller={remove}
        friend={friend}
        onRemoved={onRemoved}
      />
    </>
  );
};
