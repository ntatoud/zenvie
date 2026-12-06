import { RiLogoutBoxRLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";

import { useSignOut } from "#/modules/auth/use-sign-out.ts";

export const SignOutButton = () => {
  const signOut = useSignOut();

  return (
    <Button
      disabled={signOut.isPending}
      onClick={() => {
        signOut.mutate({ payload: {} });
      }}
      variant="destructive"
    >
      <RiLogoutBoxRLine aria-hidden data-icon="inline-start" />
      {m.auth_sign_out()}
    </Button>
  );
};
