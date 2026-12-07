import { m } from "@zenvie/i18n/messages";

import { pageTitle } from "#/modules/app/page-title.ts";

/**
 * The title of an Admin page, or of the Forbidden page the Admin area renders
 * in its place (`admin/route.tsx`). Its `head` runs after the area's, so the
 * page's own `head` must title the Forbidden page.
 */
export const adminPageTitle = (
  { forbidden }: { readonly forbidden: boolean },
  title: string
) =>
  forbidden
    ? pageTitle(m.auth_forbidden_title())
    : pageTitle(title, m.app_admin());
