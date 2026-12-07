import { m } from "@zenvie/i18n/messages";

const SEPARATOR = " | ";

/**
 * The title of a page in the browser tab: the page, then the pages that lead
 * to it, then the app. `pageTitle("Users", "Admin")` is "Users | Admin |
 * Wishlist". A blank segment, such as a name not read yet, is left out.
 */
export const pageTitle = (...segments: readonly (string | undefined)[]) =>
  [...segments, m.common_app_name()]
    .filter((segment) => segment !== undefined && segment.trim() !== "")
    .join(SEPARATOR);

/** What `headTitle` reads of a router match: the meta its `head` returned. */
interface HeadMatch {
  readonly meta?: readonly ({ readonly title?: string } | undefined)[];
}

/**
 * The title the router puts in the tab for `matches`: the deepest one a
 * route's `head` returns.
 */
export const headTitle = (matches: readonly HeadMatch[]) => {
  let title: string | undefined;

  for (const meta of matches.flatMap((match) => match.meta ?? [])) {
    title = meta?.title ?? title;
  }

  return title;
};
