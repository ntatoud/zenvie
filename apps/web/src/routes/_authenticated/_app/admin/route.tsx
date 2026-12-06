import { createFileRoute, Outlet } from "@tanstack/react-router";

import { mayOpenAdminPage } from "#/modules/admin/admin-access.ts";
import { AdminNavigation } from "#/modules/admin/admin-navigation.tsx";
import { answerForbidden } from "#/modules/auth/answer-forbidden.ts";
import { ForbiddenPage } from "#/modules/auth/forbidden-page.tsx";

interface AdminAreaContext {
  /** The User lacks the Permission of the page: it renders as Forbidden. */
  readonly forbidden: boolean;
}

const Layout = () => {
  const { forbidden } = Route.useRouteContext();

  if (forbidden) {
    return <ForbiddenPage />;
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminNavigation />
      <Outlet />
    </div>
  );
};

/**
 * The Admin area. Each page declares its Permission in `staticData`; a User
 * lacking it gets the Forbidden page in place, at the same URL, with a 403
 * on the server render (ADR 0003).
 */
export const Route = createFileRoute("/_authenticated/_app/admin")({
  // Typed: `matches` holds this route, whose context it returns.
  beforeLoad: ({ context, matches }): AdminAreaContext => {
    const forbidden = !mayOpenAdminPage(context.currentUser, matches);

    if (forbidden) {
      answerForbidden();
    }

    return { forbidden };
  },
  component: Layout,
});
