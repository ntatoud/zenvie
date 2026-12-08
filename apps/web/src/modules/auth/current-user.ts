import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";

import type { User } from "@zenvie/contracts/auth/current-user";

import { callApiInProcess } from "#/lib/in-process-api.ts";
import { eraseLocalCopy } from "#/lib/local-database.ts";
import { renewSessionWhenDue } from "#/modules/auth/renew-session.ts";
import { featureFlagsQueryOptions } from "#/modules/feature-flags/feature-flags.ts";

const getCurrentUser = createServerFn({ method: "GET" }).handler(
  async () =>
    await callApiInProcess((api) =>
      api.me
        .get()
        .pipe(Effect.catchTag("SignedOut", () => Effect.succeed(null)))
    )
);

/**
 * The current User, read once per router (the root `beforeLoad` puts it in the
 * context), after renewing their Session: without it, a User who keeps using
 * the app is still signed out 7 days after their Sign-in. No component
 * observes it, so it never gets garbage collected.
 */
export const currentUserQueryOptions = queryOptions({
  gcTime: Number.POSITIVE_INFINITY,
  queryFn: async ({ client }) => {
    await renewSessionWhenDue(client);

    return await getCurrentUser();
  },
  queryKey: ["currentUser"],
});

/**
 * After a Sign-in, Sign-up or Sign-out: erases the browser's copy, drops
 * every query, the current User included, then replaces the page with `href`,
 * which reads the new one. Keeps the Feature flags, the same for every User:
 * dropped, they would read as off on `href`, and `/welcome` would answer a 404.
 */
export const useSwitchUser = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return async (href: string) => {
    await eraseLocalCopy(queryClient);
    queryClient.removeQueries({
      predicate: ({ queryKey }) =>
        queryKey[0] !== featureFlagsQueryOptions.queryKey[0],
    });
    await navigate({ href, replace: true });
  };
};

/** After a change to the signed-in User: caches `user`, then runs the routes again. */
export const useUpdateCurrentUser = () => {
  const queryClient = useQueryClient();
  const router = useRouter();

  return async (user: typeof User.Type) => {
    queryClient.setQueryData(currentUserQueryOptions.queryKey, user);
    await router.invalidate();
  };
};
