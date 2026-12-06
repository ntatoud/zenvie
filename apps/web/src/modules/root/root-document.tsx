import { TanStackDevtools } from "@tanstack/react-devtools";
import { HeadContent, Scripts } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import type { ReactNode } from "react";

import { getLocale } from "@zenvie/i18n/runtime";
import { Toaster } from "@zenvie/ui/toast";

import { SnowfallLayer } from "#/modules/easter-egg/christmas/snowfall-layer.tsx";
import { useChristmasTheme } from "#/modules/easter-egg/christmas/use-christmas-theme.ts";
import { PreferencesProvider } from "#/modules/preferences/preferences-provider.tsx";
import { ThemeColor } from "#/modules/pwa/theme-color.tsx";
import { requestCookie } from "#/modules/root/request-cookie.ts";

export const RootDocument = ({ children }: { children: ReactNode }) => {
  const isChristmas = useChristmasTheme();

  return (
    <html
      data-christmas-theme={isChristmas ? "" : undefined}
      lang={getLocale()}
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
      </head>
      <body>
        <PreferencesProvider cookie={requestCookie()}>
          <ThemeColor />
          {children}
          <SnowfallLayer />
          <Toaster />
        </PreferencesProvider>
        <TanStackDevtools
          config={{ position: "bottom-right" }}
          plugins={[
            {
              name: "TanStack Router",
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
        <Scripts />
      </body>
    </html>
  );
};
