import { createFileRoute } from "@tanstack/react-router";

import { followSession, keepSignedInUser } from "#/lib/local-database.ts";
import { assertSignedIn } from "#/modules/auth/guard.ts";
import { SignedInArea } from "#/modules/auth/signed-in-area.tsx";

/**
 * The pages only a signed-in User reaches. A visitor is sent to `/sign-in`
 * before any of them renders, and the device's copy is erased: only a
 * signed-in User's copy opens (ADR 0019). The app's layout is `_app`'s, so a
 * page can stand outside it (the Tour).
 */
export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context, location }) => {
    const { currentUser } = context;

    await followSession(context.queryClient, currentUser?.id ?? null);
    assertSignedIn(currentUser, location.href);
    keepSignedInUser(context.queryClient, currentUser);

    return { currentUser };
  },
  component: SignedInArea,
});
