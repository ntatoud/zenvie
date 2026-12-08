import type { ComponentProps } from "react";

import { MenuTrigger } from "@zenvie/ui/menu";

import { OnlineOnly } from "#/modules/offline/online-only.tsx";

/** The trigger of a menu whose every item writes: disabled while offline, saying why. */
export const WriteMenuTrigger = ({
  disabled = false,
  ...props
}: ComponentProps<typeof MenuTrigger>) => (
  <OnlineOnly>
    {(offline) => <MenuTrigger {...props} disabled={disabled || offline} />}
  </OnlineOnly>
);
