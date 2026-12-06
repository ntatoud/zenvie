import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { m } from "@zenvie/i18n/messages";
import { getLocale } from "@zenvie/i18n/runtime";

import { withLinkLanguage } from "#/modules/preferences/link-language.ts";

export const OPEN_GRAPH_IMAGE_SIZE = { height: 630, width: 1200 } as const;

const OG_LOCALES = { en: "en_US", fr: "fr_FR" } as const;

/** The origin the request came on: a link preview needs absolute URLs. */
const requestOrigin = createIsomorphicFn()
  .server(() => new URL(getRequest().url).origin)
  .client(() => globalThis.location.origin);

/**
 * The Open Graph and Twitter tags of every page: what a link shared in a chat
 * or a post shows. The image (`og-image.{$locale}[.]png.ts`) is in the
 * Language of the request, and in the Christmas theme while its Feature flag
 * is on: at a URL of its own, as a CDN keeps each image until the next deploy.
 */
export const openGraphMeta = ({
  christmas,
}: {
  readonly christmas: boolean;
}) => {
  const locale = getLocale();
  const origin = requestOrigin();
  const description = m.app_description();

  return [
    { content: "website", property: "og:type" },
    { content: m.common_app_name(), property: "og:site_name" },
    { content: m.common_app_name(), property: "og:title" },
    { content: description, property: "og:description" },
    // Facebook draws the preview from this URL: it keeps the Language.
    {
      content: withLinkLanguage(new URL("/", origin), locale).href,
      property: "og:url",
    },
    { content: OG_LOCALES[locale], property: "og:locale" },
    {
      content: `${origin}/og-image/${christmas ? "christmas/" : ""}${locale}.png`,
      property: "og:image",
    },
    { content: "image/png", property: "og:image:type" },
    {
      content: String(OPEN_GRAPH_IMAGE_SIZE.width),
      property: "og:image:width",
    },
    {
      content: String(OPEN_GRAPH_IMAGE_SIZE.height),
      property: "og:image:height",
    },
    { content: m.open_graph_image_alt(), property: "og:image:alt" },
    { content: "summary_large_image", name: "twitter:card" },
  ];
};
