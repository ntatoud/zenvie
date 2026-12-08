import {
  RiLogoutBoxRLine,
  RiMessage2Line,
  RiShieldLine,
  RiUserLine,
} from "@remixicon/react";
import { Link } from "@tanstack/react-router";

import type { User } from "@zenvie/contracts/auth/current-user";
import { m } from "@zenvie/i18n/messages";
import { buttonVariants } from "@zenvie/ui/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@zenvie/ui/menu";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { UserMark } from "#/modules/app/user-mark.tsx";
import { useSignOut } from "#/modules/auth/use-sign-out.ts";
import { WithRole } from "#/modules/auth/with-role.tsx";
import { FeedbackDialog } from "#/modules/feedback/feedback-dialog.tsx";
import { useOffline } from "#/modules/offline/connection.ts";

const AVATAR_INSET = 4;

export const AccountMenu = ({ user }: { readonly user: typeof User.Type }) => {
  const signOut = useSignOut();
  const feedback = useResponsiveDialogController();
  const offline = useOffline();

  return (
    <>
      <Menu>
        <MenuTrigger
          render={
            <button
              aria-label={m.app_account_menu()}
              className={buttonVariants({
                className: "-mr-1",
                size: "icon-lg",
                variant: "ghost",
              })}
              type="button"
            />
          }
        >
          <UserMark pictureUrl={user.pictureUrl} userId={user.id} />
        </MenuTrigger>
        <MenuContent align="end" alignOffset={AVATAR_INSET}>
          <MenuItem render={<Link to="/account" />}>
            <RiUserLine aria-hidden />
            {m.app_tab_account()}
          </MenuItem>
          <WithRole role="admin" user={user}>
            <MenuItem render={<Link to="/admin" />}>
              <RiShieldLine aria-hidden />
              {m.app_admin()}
            </MenuItem>
          </WithRole>
          <MenuItem
            disabled={offline}
            onSelect={async () => await feedback.open()}
          >
            <RiMessage2Line aria-hidden />
            {m.feedback_open()}
            {offline ? (
              <span className="text-muted-foreground ml-auto text-xs">
                {m.offline_banner()}
              </span>
            ) : null}
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            destructive
            onSelect={async () => {
              await signOut.mutateAsync({ payload: {} });
            }}
          >
            <RiLogoutBoxRLine aria-hidden />
            {m.auth_sign_out()}
          </MenuItem>
        </MenuContent>
      </Menu>
      <FeedbackDialog controller={feedback} />
    </>
  );
};
