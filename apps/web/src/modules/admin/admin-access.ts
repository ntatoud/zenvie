import type {
  RegisteredRouter,
  StaticDataRouteOption,
} from "@tanstack/react-router";

import type { User } from "@zenvie/contracts/auth/current-user";
import type { Permission } from "@zenvie/contracts/auth/permissions";

import { hasPermission } from "#/modules/auth/has-permission.ts";

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** The Permission an Admin page requires (ADR 0003); a test fails without. */
    readonly requiredPermission?: typeof Permission.Type;
  }
}

type RouteId = keyof RegisteredRouter["routesById"];

export const ADMIN_AREA = "/_authenticated/_app/admin" satisfies RouteId;

/** A page under the Admin area; its index only redirects, so it is none. */
export const isAdminPage = (routeId: string): boolean =>
  routeId.startsWith(`${ADMIN_AREA}/`) && routeId !== `${ADMIN_AREA}/`;

export const mayOpenAdminPage = (
  user: typeof User.Type,
  matches: readonly {
    readonly routeId: string;
    readonly staticData: StaticDataRouteOption;
  }[]
): boolean => {
  const pages = matches.filter(({ routeId }) => isAdminPage(routeId));
  const page = pages.at(-1);

  return (
    page === undefined ||
    hasPermission(user, page.staticData.requiredPermission)
  );
};
