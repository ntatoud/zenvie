import { m } from "@zenvie/i18n/messages";
import { getLocale } from "@zenvie/i18n/runtime";

import { BACKGROUND_COLOR } from "#/modules/pwa/web-app-manifest.ts";

/**
 * The page the service worker shows when a navigation fails offline. It is
 * cached once, so it holds everything it needs: no stylesheet or script of the
 * app, whose hashed names change with each build. Its link reloads the address
 * that failed, which the service worker kept in the address bar.
 */
export const offlineDocument = () => `<!doctype html>
<html lang="${getLocale()}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${m.app_offline_title()} | ${m.common_app_name()}</title>
<style>
:root { color-scheme: light dark; font-family: system-ui, sans-serif; }
body { margin: 0; min-height: 100dvh; display: grid; place-content: center; gap: 1rem; padding: 1.5rem; text-align: center; background: light-dark(${BACKGROUND_COLOR.light}, ${BACKGROUND_COLOR.dark}); }
h1 { margin: 0; font-size: 1.25rem; }
p { margin: 0; max-width: 24rem; opacity: 0.7; }
a { justify-self: center; padding: 0.5rem 1rem; border-radius: 0.5rem; background: CanvasText; color: Canvas; text-decoration: none; font-weight: 500; }
</style>
</head>
<body>
<h1>${m.app_offline_title()}</h1>
<p>${m.app_offline_description()}</p>
<a href="">${m.common_try_again()}</a>
</body>
</html>
`;
