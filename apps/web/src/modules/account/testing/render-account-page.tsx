import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
  useRouteContext,
} from "@tanstack/react-router";
import { onTestFinished } from "vite-plus/test";
import { render } from "vitest-browser-react";

import type { User } from "@zenvie/contracts/auth/current-user";
import { cookieName } from "@zenvie/i18n/runtime";
import { Toaster } from "@zenvie/ui/toast";

import { AccountPage } from "#/modules/account/account-page.tsx";
import { currentUserQueryOptions } from "#/modules/auth/current-user.ts";
import { PreferencesProvider } from "#/modules/preferences/preferences-provider.tsx";

/** Ada, without a Profile picture. */
export const ada = {
  displayName: "Ada Lovelace",
  email: "ada@example.com",
  handle: "ada",
  id: "0196f0c4-0000-7000-8000-000000000001",
  pictureHash: null,
  role: null,
} satisfies typeof User.Type;

const AccountRoute = () => {
  const { currentUser } = useRouteContext({ strict: false });

  return currentUser ? <AccountPage user={currentUser} /> : null;
};

/**
 * `/account`, in the Language of the cookie, for `user`: the root route reads
 * them from the query cache, as the app's does, so a change to them shows once
 * the routes run again.
 */
export const renderAccountPage = async (
  user: typeof User.Type = ada
): Promise<void> => {
  onTestFinished(async () => {
    // Other tests run in English and the System scheme, the Preferences without a cookie.
    await cookieStore.delete(cookieName);
    await cookieStore.delete("color-scheme");
  });

  const queryClient = new QueryClient();
  queryClient.setQueryData(currentUserQueryOptions.queryKey, user);

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: createRootRoute({
      beforeLoad: async () => ({
        currentUser: await queryClient.query({
          ...currentUserQueryOptions,
          staleTime: "static",
        }),
      }),
      component: () => (
        <PreferencesProvider>
          <AccountRoute />
        </PreferencesProvider>
      ),
    }),
  });

  await render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>
  );
};
