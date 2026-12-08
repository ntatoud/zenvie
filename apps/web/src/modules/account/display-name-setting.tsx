import type { User } from "@zenvie/contracts/auth/current-user";
import { m } from "@zenvie/i18n/messages";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { AccountSetting } from "#/modules/account/account-setting.tsx";
import { DisplayNameDialog } from "#/modules/account/display-name-dialog.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";

export const DisplayNameSetting = ({
  user,
  valueClassName,
}: {
  readonly user: typeof User.Type;
  readonly valueClassName: string;
}) => {
  const edit = useResponsiveDialogController();

  return (
    <AccountSetting label={m.auth_display_name_label()}>
      <div className="flex w-full items-center justify-between gap-3 @xl:justify-end">
        <span className={valueClassName}>{user.displayName}</span>
        <WriteButton
          aria-label={m.account_display_name_edit_label()}
          className="-mr-3"
          onClick={async () => await edit.open()}
          size="sm"
          variant="ghost"
        >
          {m.account_display_name_edit()}
        </WriteButton>
      </div>
      <DisplayNameDialog controller={edit} user={user} />
    </AccountSetting>
  );
};
