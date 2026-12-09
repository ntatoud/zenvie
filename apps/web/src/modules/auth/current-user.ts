import { queryOptions, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";

import type { User } from "@zenvie/contracts/auth/current-user";

import { callApiInProcess } from "#/lib/in-process-api.ts";
import { eraseLocalCopy, signedInUserOffline } from "#/lib/local-database.ts";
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
 * The current User, read once per router into the root's context, after
 * renewing their Session so it does not end 7 days after Sign-in. With no
 * network, the User the device's copy belongs to (ADR 0023). Never collected.
 */
export const currentUserQueryOptions = queryOptions({
  gcTime: Number.POSITIVE_INFINITY,
  networkMode: "always",
  queryFn: async ({ client }) => {
    await renewSessionWhenDue(client);

    try {
      return await getCurrentUser();
    } catch (error) {
      const kept = signedInUserOffline();

      if (kept === undefined) {
        throw error;
      }

      return kept;
    }
  },
  queryKey: ["currentUser"],
});

/**
 * The signed-in User the root route read, for a change shown before the
 * server answers it. Only a page under `_authenticated` asks.
 */
export const signedInUser = (queryClient: QueryClient) => {
  const user = queryClient.getQueryData(currentUserQueryOptions.queryKey);

  if (user === undefined || user === null) {
    throw new Error("No signed-in User");
  }

  return user;
};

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
