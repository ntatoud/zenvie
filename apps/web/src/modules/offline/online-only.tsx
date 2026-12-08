import type { ReactElement } from "react";

import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@zenvie/ui/tooltip";

import { useOffline } from "#/modules/offline/connection.ts";

/**
 * An action that writes: `children` gets `true` to draw it disabled while
 * offline, and the reason shows on hover, and in a toast on tap.
 */
export const OnlineOnly = ({
  children,
}: {
  readonly children: (disabled: boolean) => ReactElement;
}) => {
  const offline = useOffline();

  if (!offline) {
    return children(false);
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className="inline-flex cursor-pointer select-none"
            onClick={() => {
              toast.info(m.offline_write_disabled());
            }}
            role="presentation"
          />
        }
      >
        {children(true)}
      </TooltipTrigger>
      <TooltipContent>{m.offline_write_disabled()}</TooltipContent>
    </Tooltip>
  );
};
