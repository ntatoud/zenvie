import { notFound, redirect } from "@tanstack/react-router";

import type { User } from "@zenvie/contracts/auth/current-user";

import type { InviteView } from "#/modules/invite/get-invite.ts";

export const assertInviteOpens: (
  invite: InviteView | null,
  currentUser: typeof User.Type | null
) => asserts invite is InviteView = (invite, currentUser) => {
  if (invite === null) {
    notFound({ throw: true });
  } else if (currentUser?.id === invite.inviter.id) {
    redirect({ throw: true, to: "/friends" });
  } else if (invite.alreadyFriends) {
    redirect({
      params: { handle: invite.inviter.handle },
      throw: true,
      to: "/friends/$handle",
    });
  }
};
