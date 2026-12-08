import type { ReactNode } from "react";

import type { User } from "@zenvie/contracts/auth/current-user";
import { m } from "@zenvie/i18n/messages";

import { AccountMenu } from "#/modules/app/account-menu.tsx";
import { HeaderLogo } from "#/modules/app/header-logo.tsx";
import { SlidingTabs } from "#/modules/app/sliding-tabs.tsx";
import { TabBar } from "#/modules/app/tab-bar.tsx";
import { PAGE_TABS } from "#/modules/app/tabs.ts";
import { usePreloadTabs } from "#/modules/app/use-preload-tabs.ts";
import { NotificationsBell } from "#/modules/notifications/notifications-bell.tsx";
import { OfflineBanner } from "#/modules/offline/offline-banner.tsx";

export const AppLayout = ({
  user,
  children,
}: {
  readonly user: typeof User.Type;
  readonly children: ReactNode;
}) => {
  usePreloadTabs();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-background/80 pt-safe view-transition-top-bar sticky top-0 z-10 hidden border-b backdrop-blur-xl backdrop-saturate-150 md:block">
        <div className="px-safe-6 mx-auto flex h-16 max-w-3xl items-center gap-6">
          <div className="flex flex-1">
            <HeaderLogo />
          </div>
          <nav aria-label={m.app_main_navigation()}>
            <SlidingTabs
              className="bg-muted h-10"
              tabClassName="gap-2 px-4 text-sm"
              tabs={PAGE_TABS}
            />
          </nav>
          <div className="flex flex-1 items-center justify-end gap-1">
            <NotificationsBell />
            <AccountMenu user={user} />
          </div>
        </div>
      </header>
      <main className="pb-tab-bar px-safe-4 pt-safe-5 md:px-safe-6 mx-auto flex w-full max-w-3xl flex-1 flex-col md:pt-8 md:pb-8">
        <OfflineBanner />
        {children}
      </main>
      <TabBar user={user} />
    </div>
  );
};
