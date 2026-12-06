import { useMutation } from "@tanstack/react-query";

import { DEV_USERS } from "@zenvie/contracts/auth/dev-sign-in";
import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@zenvie/ui/combobox";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@zenvie/ui/popover";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { useSwitchUser } from "#/modules/auth/current-user.ts";

/** Offered in development and in a Deploy Preview, as the server answers (ADR 0006). */
export const DEV_SIGN_IN_OFFERED =
  import.meta.env.DEV || globalThis.__NETLIFY_CONTEXT__ === "deploy-preview";

const PINNED_HANDLES = new Set<string>(["user", "friend", "admin"]);

const pinnedUsers = DEV_USERS.filter(({ handle }) =>
  PINNED_HANDLES.has(handle)
);

const otherUsers = DEV_USERS.filter(
  ({ handle }) => !PINNED_HANDLES.has(handle)
);

const labelOf = ({
  displayName,
  email,
}: {
  readonly displayName: string;
  readonly email: string;
}) => `${displayName} (${email})`;

const noUser: string | null = null;

/** Signs in as a seeded User in one click, then lands on `redirect`. */
export const DevSignIn = ({
  redirect = "/",
}: {
  readonly redirect?: string;
}) => {
  const switchUser = useSwitchUser();
  const devSignIn = useMutation(api.auth.devSignIn.mutationOptions());

  const signInAs = async (email: string) => {
    try {
      await devSignIn.mutateAsync({ payload: { email } });
    } catch {
      toast.error(m.auth_dev_sign_in_failed({ email }));

      return;
    }

    await switchUser(redirect);
  };

  return (
    <Popover>
      <PopoverTrigger render={<Button size="sm" variant="outline" />}>
        {m.auth_dev_sign_in_title()}
      </PopoverTrigger>
      <PopoverContent align="end" side="bottom">
        <PopoverHeader>
          <PopoverTitle>{m.auth_dev_sign_in_title()}</PopoverTitle>
        </PopoverHeader>
        <div className="flex flex-wrap gap-2">
          {pinnedUsers.map((user) => (
            <Button
              disabled={devSignIn.isPending}
              key={user.email}
              onClick={async () => {
                await signInAs(user.email);
              }}
              size="sm"
              variant="outline"
            >
              {user.displayName}
            </Button>
          ))}
        </div>
        <Combobox
          disabled={devSignIn.isPending}
          onValueChange={(email) => {
            if (email !== null) {
              void signInAs(email);
            }
          }}
          value={noUser}
        >
          <ComboboxInput
            aria-label={m.auth_dev_sign_in_other()}
            className="w-full"
            disabled={devSignIn.isPending}
            placeholder={m.auth_dev_sign_in_other()}
            size="sm"
          />
          <ComboboxContent>
            <ComboboxEmpty>{m.form_nothing_found()}</ComboboxEmpty>
            <ComboboxList>
              {otherUsers.map((user) => (
                <ComboboxItem
                  key={user.email}
                  label={labelOf(user)}
                  value={user.email}
                >
                  {labelOf(user)}
                </ComboboxItem>
              ))}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </PopoverContent>
    </Popover>
  );
};
