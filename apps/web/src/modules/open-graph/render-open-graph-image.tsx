import interFont from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?inline";
import nunitoFont from "@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?inline";
import { Renderer } from "takumi-js/node";
import { ImageResponse } from "takumi-js/response";

import { OpenGraphImage } from "#/modules/open-graph/open-graph-image.tsx";
import { OPEN_GRAPH_IMAGE_SIZE } from "#/modules/open-graph/open-graph-meta.ts";

import appCss from "#/styles.css?inline";

/** The bytes of a font Vite inlined as a `data:` URL. */
const fontBytes = (dataUrl: string): Buffer =>
  Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

// Takumi reads no system font, nor the `@font-face` of the stylesheet, whose
// files the server does not serve itself: the theme's fonts, under the names
// its `--font-*` give them, decoded once per process.
const renderer = new Renderer();

const fontsLoaded = Promise.all([
  renderer.registerFont({ data: fontBytes(interFont), name: "Inter Variable" }),
  renderer.registerFont({
    data: fontBytes(nunitoFont),
    name: "Nunito Variable",
  }),
]);

export const renderOpenGraphImage = async ({
  christmas,
}: {
  readonly christmas: boolean;
}): Promise<Response> => {
  await fontsLoaded;

  return new ImageResponse(<OpenGraphImage christmas={christmas} />, {
    ...OPEN_GRAPH_IMAGE_SIZE,
    css: appCss,
    format: "png",
    headers: {
      "Cache-Control": "public, max-age=86400",
      // Netlify's CDN keeps it until the next deploy, which may redraw it.
      "Netlify-CDN-Cache-Control": "public, durable, s-maxage=31536000",
    },
    renderer,
  });
};
