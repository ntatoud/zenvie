import type { ComponentProps } from "react";

import { Button } from "@zenvie/ui/button";

import { OnlineOnly } from "#/modules/offline/online-only.tsx";

/**
 * A `Button` that writes: disabled while offline, saying why.
 * `wrapperClassName` sizes its wrapper, `grid w-full` for a full-width button.
 */
export const WriteButton = ({
  disabled = false,
  wrapperClassName,
  ...props
}: ComponentProps<typeof Button> & { readonly wrapperClassName?: string }) => (
  <OnlineOnly className={wrapperClassName}>
    {(offline) => <Button {...props} disabled={disabled || offline} />}
  </OnlineOnly>
);
