import { RiLoader4Line } from "@remixicon/react";
import { useEffect, useState } from "react";

import { m } from "@zenvie/i18n/messages";

export const SLOW_LOADING_AFTER_MS = 2500;

export const SlowLoadingHint = () => {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsSlow(true);
    }, SLOW_LOADING_AFTER_MS);

    return () => {
      clearTimeout(timer);
    };
  }, []);

  if (!isSlow) {
    return null;
  }

  return (
    <p className="text-muted-foreground motion-safe:animate-rise flex items-center gap-2 text-sm">
      <RiLoader4Line aria-hidden="true" className="size-4 animate-spin" />
      {m.app_slow_loading()}
    </p>
  );
};
