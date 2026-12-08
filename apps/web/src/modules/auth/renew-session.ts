import type { QueryClient } from "@tanstack/react-query";

import { api } from "#/lib/api.ts";

/**
 * Pushes the Session's 7-day idle expiry back, once a day at most (a refusal
 * leaves it as it was). It ends the old cookie at once, so a request in flight
 * with it answers 401: call it before the page's first request.
 */
export const renewSessionWhenDue = async (client: QueryClient) => {
  await client
    .getMutationCache()
    .build(client, {
      ...api.session.renewSession.mutationOptions(),
      networkMode: "always",
    })
    .execute({ payload: {} })
    .catch(() => null);
};
