import type { User } from "@zenvie/contracts/auth/current-user";
import { m } from "@zenvie/i18n/messages";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";

import { AccountSetting } from "#/modules/account/account-setting.tsx";
import { HandleDialog } from "#/modules/account/handle-dialog.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";

export const HandleSetting = ({
  user,
  valueClassName,
}: {
  readonly user: typeof User.Type;
  readonly valueClassName: string;
}) => {
  const edit = useResponsiveDialogController();

  return (
    <AccountSetting label={m.auth_handle_label()}>
      <div className="flex w-full items-center justify-between gap-3 @xl:justify-end">
        <span className={valueClassName}>
          {m.common_handle({ handle: user.handle })}
        </span>
        <WriteButton
          aria-label={m.account_handle_edit_label()}
          className="-mr-3"
          onClick={async () => await edit.open()}
          size="sm"
          variant="ghost"
        >
          {m.account_handle_edit()}
        </WriteButton>
      </div>
      <HandleDialog controller={edit} user={user} />
    </AccountSetting>
  );
};
