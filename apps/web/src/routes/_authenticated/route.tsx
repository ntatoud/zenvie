import { createFileRoute } from "@tanstack/react-router";

import { assertSignedIn } from "#/modules/auth/guard.ts";

/**
 * The pages only a signed-in User reaches. A visitor is sent to `/sign-in`
 * before any of them renders. The app's
 * layout is `_app`'s, so a page can stand outside it (the Tour).
 */
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ context, location }) => {
    const { currentUser } = context;

    assertSignedIn(currentUser, location.href);

    return { currentUser };
  },
});
