import { RiWifiOffLine } from "@remixicon/react";
import { useQueryClient } from "@tanstack/react-query";

import { m } from "@zenvie/i18n/messages";

import { localPersistence } from "#/lib/local-database.ts";
import { useOffline } from "#/modules/offline/connection.ts";

/**
 * Says the app is offline while it is. It promises what was last seen only
 * when the device keeps a copy: without OPFS, nothing outlives the page.
 */
export const OfflineBanner = () => {
  const offline = useOffline();
  const keepsCopy = localPersistence(useQueryClient()) !== undefined;

  if (!offline) {
    return null;
  }

  return (
    <output className="bg-muted text-muted-foreground mb-4 flex items-center justify-center gap-2 self-center rounded-full px-3 py-1.5 text-xs">
      <RiWifiOffLine aria-hidden className="size-3.5" />
      {keepsCopy ? m.offline_banner_copy() : m.offline_banner()}
    </output>
  );
};
