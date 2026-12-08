import { useMutation } from "@tanstack/react-query";

import type { User } from "@zenvie/contracts/auth/current-user";
import { m } from "@zenvie/i18n/messages";
import { Switch } from "@zenvie/ui/switch";

import { api } from "#/lib/api.ts";
import { toastingFailure } from "#/lib/invalidate.ts";
import { AccountSetting } from "#/modules/account/account-setting.tsx";
import { useUpdateCurrentUser } from "#/modules/auth/current-user.ts";
import { OnlineOnly } from "#/modules/offline/online-only.tsx";

/** Let others find me by name: off, User search finds the User by their exact Handle alone. */
export const FindableByNameSetting = ({
  user,
}: {
  readonly user: typeof User.Type;
}) => {
  const updateCurrentUser = useUpdateCurrentUser();

  const set = useMutation(
    api.me.setFindableByName.mutationOptions({
      ...toastingFailure(m.account_findable_failed),
      onSuccess: async (changed) => {
        await updateCurrentUser(changed);
      },
    })
  );

  const checked = set.isPending
    ? set.variables.payload.findableByName
    : user.findableByName;

  return (
    <AccountSetting
      description={m.account_findable_description()}
      label={m.account_findable_label()}
    >
      <OnlineOnly>
        {(offline) => (
          <Switch
            aria-label={m.account_findable_label()}
            checked={checked}
            disabled={set.isPending || offline}
            onCheckedChange={(next) => {
              set.mutate({ payload: { findableByName: next } });
            }}
          />
        )}
      </OnlineOnly>
    </AccountSetting>
  );
};
