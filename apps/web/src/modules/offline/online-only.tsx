import type { ReactElement } from "react";

import { m } from "@zenvie/i18n/messages";
import { toast } from "@zenvie/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@zenvie/ui/tooltip";

import { useOffline } from "#/modules/offline/connection.ts";

/**
 * An action that writes: `children` gets `true` to draw it disabled while
 * offline, and the reason shows on hover, and in a toast on tap. The wrapper
 * keeps one shape online and offline, a grid that stretches its child;
 * `className` sizes it (`grid w-full` for a full-width action).
 */
export const OnlineOnly = ({
  children,
  className = "inline-grid",
}: {
  readonly children: (disabled: boolean) => ReactElement;
  readonly className?: string;
}) => {
  const offline = useOffline();

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={`${className} select-none`}
            onClick={() => {
              if (offline) {
                toast.info(m.offline_write_disabled());
              }
            }}
            role="presentation"
          />
        }
      >
        {children(offline)}
      </TooltipTrigger>
      {offline ? (
        <TooltipContent>{m.offline_write_disabled()}</TooltipContent>
      ) : null}
    </Tooltip>
  );
};
