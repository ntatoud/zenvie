import { RiLogoutBoxRLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";

import { useSignOut } from "#/modules/auth/use-sign-out.ts";
import { WriteButton } from "#/modules/offline/write-button.tsx";

export const SignOutButton = () => {
  const signOut = useSignOut();

  return (
    <WriteButton
      disabled={signOut.isPending}
      onClick={() => {
        signOut.mutate({ payload: {} });
      }}
      variant="destructive"
    >
      <RiLogoutBoxRLine aria-hidden data-icon="inline-start" />
      {m.auth_sign_out()}
    </WriteButton>
  );
};
