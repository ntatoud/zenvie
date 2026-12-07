import { Result } from "effect";
import { HttpServerRequest } from "effect/http";

import {
  baseLocale,
  extractLocaleFromRequestWithStrategies,
} from "@zenvie/i18n/runtime";

/**
 * The Language of `request`, as the web app resolves a page's: its `language`
 * cookie, then its `Accept-Language`, then English. The web app's own link
 * strategy is left out: a Sign-up comes from a page, never a shared link. The
 * host hands the server a Web `Request`, which `toWebResult` returns as is.
 */
export const requestLanguage = (request: HttpServerRequest.HttpServerRequest) =>
  Result.getOrElse(
    Result.map(HttpServerRequest.toWebResult(request), (webRequest) =>
      extractLocaleFromRequestWithStrategies(webRequest, [
        "cookie",
        "preferredLanguage",
        "baseLocale",
      ])
    ),
    () => baseLocale
  );
