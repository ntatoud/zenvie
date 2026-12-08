import type { ComponentProps } from "react";

import { MenuItem } from "@zenvie/ui/menu";

import { OnlineOnly } from "#/modules/offline/online-only.tsx";

/** A menu item that writes: disabled while offline, saying why. */
export const WriteMenuItem = ({
  disabled = false,
  ...props
}: ComponentProps<typeof MenuItem>) => (
  <OnlineOnly className="grid">
    {(offline) => <MenuItem {...props} disabled={disabled || offline} />}
  </OnlineOnly>
);
