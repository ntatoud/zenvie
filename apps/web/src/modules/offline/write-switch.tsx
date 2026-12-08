import type { ComponentProps } from "react";

import { Switch } from "@zenvie/ui/switch";

import { OnlineOnly } from "#/modules/offline/online-only.tsx";

/** A `Switch` that writes: disabled while offline, saying why. */
export const WriteSwitch = ({
  disabled = false,
  ...props
}: ComponentProps<typeof Switch>) => (
  <OnlineOnly>
    {(offline) => <Switch {...props} disabled={disabled || offline} />}
  </OnlineOnly>
);
