import { m } from "@zenvie/i18n/messages";
import { getLocale } from "@zenvie/i18n/runtime";

/**
 * The page background of the light and dark themes (`--background` of
 * `@zenvie/brand/theme.css`, in sRGB): the browser paints them before any
 * CSS loads, on the splash screen and in the title bar.
 */
export const BACKGROUND_COLOR = { dark: "#0c0e1c", light: "#fbfaf6" } as const;

/** The page background of the Christmas theme, for the title bar while its Feature flag is on. */
export const CHRISTMAS_BACKGROUND_COLOR = {
  dark: "#05170f",
  light: "#fcf8f0",
} as const;

/**
 * Android reads its colors only at install and on Chrome updates, and stable
 * Chrome ignores `user_preferences`, so they follow the request's
 * `Sec-CH-Prefers-Color-Scheme` (light without it), never the in-app scheme.
 */
export const webAppManifest = ({
  christmas,
  request,
}: {
  readonly christmas: boolean;
  readonly request: Request;
}) => {
  const background = christmas ? CHRISTMAS_BACKGROUND_COLOR : BACKGROUND_COLOR;
  const icon = christmas ? "icon-christmas" : "icon";

  const color =
    background[
      request.headers.get("sec-ch-prefers-color-scheme") === "dark"
        ? "dark"
        : "light"
    ];

  return {
    background_color: color,
    description: m.app_description(),
    dir: "ltr",
    display: "standalone",
    icons: [
      { sizes: "any", src: `/icons/${icon}.svg`, type: "image/svg+xml" },
      { sizes: "192x192", src: `/icons/${icon}-192.png`, type: "image/png" },
      { sizes: "512x512", src: `/icons/${icon}-512.png`, type: "image/png" },
      {
        purpose: "maskable",
        sizes: "512x512",
        src: `/icons/${icon}-maskable-512.png`,
        type: "image/png",
      },
    ],
    // The app's identity: installs stay one app whatever `start_url` becomes.
    id: "/",
    lang: getLocale(),
    name: m.common_app_name(),
    scope: "/",
    short_name: m.common_app_name(),
    start_url: "/",
    theme_color: color,
    // For a browser that reads it: the dark colors on a dark device, whatever the scheme at install.
    user_preferences: {
      color_scheme_dark: {
        background_color: background.dark,
        theme_color: background.dark,
      },
    },
  };
};
