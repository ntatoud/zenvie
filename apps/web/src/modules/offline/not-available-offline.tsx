import { RiWifiOffLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";

import { EmptyState } from "#/modules/app/empty-state.tsx";

/** A page whose data the device never kept, while offline. */
export const NotAvailableOffline = () => (
  <EmptyState
    description={m.offline_not_available_description()}
    icon={<RiWifiOffLine aria-hidden />}
    title={m.offline_not_available_title()}
  />
);
