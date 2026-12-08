import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";

import { useOffline } from "#/modules/offline/connection.ts";
import { NotAvailableOffline } from "#/modules/offline/not-available-offline.tsx";

/**
 * A load that failed: what failed, and a button to try again. Offline, it
 * says the page is not available offline instead.
 */
export const RetryAlert = ({
  isRetrying,
  message,
  onRetry,
}: {
  readonly isRetrying: boolean;
  readonly message: string;
  readonly onRetry: () => Promise<void>;
}) => {
  const offline = useOffline();

  if (offline) {
    return <NotAvailableOffline isRetrying={isRetrying} onRetry={onRetry} />;
  }

  return (
    <p
      className="text-destructive flex items-center gap-2 text-sm"
      role="alert"
    >
      <span>{message}</span>
      <Button disabled={isRetrying} onClick={onRetry} size="sm" variant="link">
        {m.common_try_again()}
      </Button>
    </p>
  );
};
