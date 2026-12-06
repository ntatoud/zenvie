import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Effect } from "effect";

import type { User } from "@zenvie/contracts/auth/current-user";

import { callApiInProcess } from "#/lib/in-process-api.ts";

/** The User of the request's Session, or `null`, verified by the API itself, in process. */
const getCurrentUser = createServerFn({ method: "GET" }).handler(
  async (): Promise<typeof User.Type | null> =>
    await callApiInProcess((api) =>
      api.me
        .get()
        .pipe(Effect.catchTag("SignedOut", () => Effect.succeed(null)))
    )
);

/**
 * The current User, read once per router (the root `beforeLoad` puts it in the
 * context). No component observes it, so it never gets garbage collected.
 */
export const currentUserQueryOptions = queryOptions({
  gcTime: Number.POSITIVE_INFINITY,
  queryFn: async () => await getCurrentUser(),
  queryKey: ["currentUser"],
});

/**
 * After a Sign-in, Sign-up or Sign-out: drops every query, the current User
 * included, then replaces the page with `href`, which reads the new one.
 */
export const useSwitchUser = (): ((href: string) => Promise<void>) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return async (href) => {
    queryClient.removeQueries();
    await navigate({ href, replace: true });
  };
};

/** After a change to the signed-in User: caches `user`, then runs the routes again. */
export const useUpdateCurrentUser = (): ((
  user: typeof User.Type
) => Promise<void>) => {
  const queryClient = useQueryClient();
  const router = useRouter();

  return async (user) => {
    queryClient.setQueryData(currentUserQueryOptions.queryKey, user);
    await router.invalidate();
  };
};
