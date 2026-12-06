import {
  cookieName,
  defineCustomClientStrategy,
  defineCustomServerStrategy,
} from "@zenvie/i18n/runtime";

/** The search param a shared link carries the sharer's Language in. */
const LINK_LANGUAGE_PARAM = cookieName;

/**
 * A link the User shares carries their Language (`?language=fr`): the app that
 * draws its preview reads the page without the `language` cookie, and would
 * otherwise get it in English.
 */
export const withLinkLanguage = (url: URL, locale: string): URL => {
  const shared = new URL(url);

  shared.searchParams.set(LINK_LANGUAGE_PARAM, locale);

  return shared;
};

const hasLanguageCookie = (request: Request): boolean =>
  request.headers
    .get("cookie")
    ?.split(";")
    .some((cookie) => cookie.trim().startsWith(`${cookieName}=`)) ?? false;

/**
 * The `custom-link` strategy of `paraglide.config.js`. Paraglide runs it before
 * the others, so it steps aside when the cookie is set. In the browser it reads
 * the Language the server rendered, so hydration agrees with it.
 */
export const defineLinkLanguageStrategy = () => {
  defineCustomServerStrategy("custom-link", {
    getLocale: (request) =>
      request === undefined || hasLanguageCookie(request)
        ? undefined
        : (new URL(request.url).searchParams.get(LINK_LANGUAGE_PARAM) ??
          undefined),
  });
  defineCustomClientStrategy("custom-link", {
    // Paraglide also asks it on the server, outside a request.
    getLocale: () => globalThis.document?.documentElement.lang || undefined,
    setLocale: () => {
      // Nothing to keep: the Language Preference writes the cookie, which comes first.
    },
  });
};
