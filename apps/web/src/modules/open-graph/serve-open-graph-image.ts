import { cookieName, isLocale } from "@zenvie/i18n/runtime";
import { paraglideMiddleware } from "@zenvie/i18n/server";

import { renderOpenGraphImage } from "#/modules/open-graph/render-open-graph-image.tsx";

/** The Open Graph image in the Language of the path, 404 for one the app has not. */
export const serveOpenGraphImage = async (
  request: Request,
  locale: string,
  theme: { readonly christmas: boolean }
) => {
  if (!isLocale(locale)) {
    return new Response(null, { status: 404 });
  }

  return await paraglideMiddleware(
    new Request(request.url, {
      headers: { cookie: `${cookieName}=${locale}` },
    }),
    async () => await renderOpenGraphImage(theme)
  );
};
