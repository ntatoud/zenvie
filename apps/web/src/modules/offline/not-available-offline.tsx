import { RiWifiOffLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";

import { EmptyState } from "#/modules/app/empty-state.tsx";

/**
 * A page whose data the device never kept, while offline. Its Try again
 * covers a server that is down while the device still has a network.
 */
export const NotAvailableOffline = ({
  isRetrying,
  onRetry,
}: {
  readonly isRetrying: boolean;
  readonly onRetry: () => Promise<void>;
}) => (
  <EmptyState
    action={
      <Button
        disabled={isRetrying}
        onClick={onRetry}
        size="sm"
        variant="outline"
      >
        {m.common_try_again()}
      </Button>
    }
    description={m.offline_not_available_description()}
    icon={<RiWifiOffLine aria-hidden />}
    title={m.offline_not_available_title()}
  />
);
