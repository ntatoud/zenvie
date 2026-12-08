import { useMutation } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";
import { Skeleton } from "@zenvie/ui/skeleton";
import { Switch } from "@zenvie/ui/switch";

import { api } from "#/lib/api.ts";
import { invalidateOnSettled, toastingFailure } from "#/lib/invalidate.ts";
import { AccountSetting } from "#/modules/account/account-setting.tsx";
import { QueryStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";

const MESSAGES = {
  loadFailed: m.account_findable_load_failed,
  loading: m.account_findable_loading,
} satisfies QueryMessages;

const FindableByNameSwitch = ({
  findableByName,
}: {
  readonly findableByName: boolean;
}) => {
  const set = useMutation(
    api.me.setFindableByName.mutationOptions({
      ...invalidateOnSettled(api.me.findableByName.queryOptions().queryKey),
      ...toastingFailure(m.account_findable_failed),
    })
  );

  const checked = set.isPending
    ? set.variables.payload.findableByName
    : findableByName;

  return (
    <Switch
      aria-label={m.account_findable_label()}
      checked={checked}
      disabled={set.isPending}
      onCheckedChange={(next) => {
        set.mutate({ payload: { findableByName: next } });
      }}
    />
  );
};

/** Let others find me by name: off, User search finds the User by their exact Handle alone. */
export const FindableByNameSetting = () => (
  <AccountSetting
    description={m.account_findable_description()}
    label={m.account_findable_label()}
  >
    <QueryStates
      messages={MESSAGES}
      options={api.me.findableByName.queryOptions()}
      skeleton={
        <Skeleton aria-hidden="true" className="h-5 w-11 rounded-full" />
      }
    >
      {({ findableByName }) => (
        <FindableByNameSwitch findableByName={findableByName} />
      )}
    </QueryStates>
  </AccountSetting>
);
