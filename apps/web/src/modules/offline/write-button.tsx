import type { ComponentProps } from "react";

import { Button } from "@zenvie/ui/button";

import { OnlineOnly } from "#/modules/offline/online-only.tsx";

/** A `Button` that writes: disabled while offline, saying why. */
export const WriteButton = ({
  disabled = false,
  ...props
}: ComponentProps<typeof Button>) => (
  <OnlineOnly>
    {(offline) => <Button {...props} disabled={disabled || offline} />}
  </OnlineOnly>
);
