import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

import { paraglideMiddleware } from "@zenvie/i18n/server";

import { X_ROBOTS_TAG } from "#/modules/crawlers/robots.ts";
import { defineLinkLanguageStrategy } from "#/modules/preferences/link-language.ts";

defineLinkLanguageStrategy();

/**
 * The Language comes from the `language` cookie, then a shared link's
 * `language` param, then `Accept-Language`, so server render and browser agree.
 * `Accept-CH` asks for the color scheme, which the web app manifest reads.
 */
export default createServerEntry({
  fetch: async (request, options) => {
    const response = await paraglideMiddleware(
      request,
      async () => await handler.fetch(request, options)
    );

    // A copy: the headers of a Response from `fetch` or `Response.redirect` are immutable.
    const tagged = new Response(response.body, response);
    tagged.headers.set("X-Robots-Tag", X_ROBOTS_TAG);

    if ((tagged.headers.get("content-type") ?? "").startsWith("text/html")) {
      tagged.headers.append("Accept-CH", "Sec-CH-Prefers-Color-Scheme");
    }

    return tagged;
  },
});
