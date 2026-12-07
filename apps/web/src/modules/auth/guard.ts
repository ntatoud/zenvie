import { redirect } from "@tanstack/react-router";

import type { User } from "@zenvie/contracts/auth/current-user";

type MaybeUser = typeof User.Type | null;

/**
 * The `beforeLoad` rule of `_authenticated`: a signed-in User goes on; a
 * visitor goes to `/sign-in`, which brings them back to `href` once signed in.
 */
export const assertSignedIn: (
  user: MaybeUser,
  href: string
) => asserts user is typeof User.Type = (user, href) => {
  if (user === null) {
    redirect({ search: { redirect: href }, throw: true, to: "/sign-in" });
  }
};

/** The `beforeLoad` rule of `_public`: a signed-in User goes to `/`. */
export const refuseSignedIn = (user: MaybeUser) => {
  if (user !== null) {
    redirect({ throw: true, to: "/" });
  }
};
