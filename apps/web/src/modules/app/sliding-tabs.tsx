import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "cn";
import type { CSSProperties, ReactNode } from "react";

import { isOnTab } from "#/modules/app/tabs.ts";
import type {
  ACCOUNT_TAB,
  NOTIFICATIONS_TAB,
  PAGE_TABS,
} from "#/modules/app/tabs.ts";

/** `mark` replaces the icon, and the label then is for a screen reader only; `badge` sits on the icon's corner. */
type Tab = (
  | (typeof PAGE_TABS)[number]
  | typeof NOTIFICATIONS_TAB
  | typeof ACCOUNT_TAB
) & {
  readonly mark?: ReactNode;
  readonly badge?: ReactNode;
};

/** Links, not a SegmentedControl: each tab is a page. */
export const SlidingTabs = ({
  tabs,
  iconsOnly = false,
  className,
  tabClassName,
}: {
  readonly tabs: readonly Tab[];
  readonly iconsOnly?: boolean;
  readonly className?: string;
  readonly tabClassName?: string;
}) => {
  const { pathname } = useLocation();

  const current = tabs.findIndex((tab) => isOnTab(tab, pathname));

  const position: CSSProperties &
    Record<"--tab-count" | "--tab-index", number> = {
    "--tab-count": tabs.length,
    "--tab-index": current,
  };

  return (
    <div
      className={cn(
        "relative isolate grid auto-cols-fr grid-flow-col gap-1 rounded-full p-1",
        className
      )}
      style={position}
    >
      {current === -1 ? null : (
        <span
          aria-hidden
          className="bg-primary tab-bar-indicator absolute inset-y-1 left-1 -z-10 rounded-full shadow-sm motion-reduce:transition-none"
        />
      )}
      {tabs.map((tab, index) => (
        <Link
          aria-current={index === current ? "page" : undefined}
          activeOptions={{ exact: true }}
          className={cn(
            "group text-muted-foreground hover:text-foreground aria-[current=page]:text-primary-foreground focus-visible:ring-ring/50 hit-area relative flex min-w-0 items-center justify-center rounded-full font-medium transition-colors duration-200 outline-none focus-visible:ring-3",
            tabClassName
          )}
          key={tab.to}
          to={tab.to}
        >
          {tab.mark ?? <tab.icon aria-hidden className="size-5 shrink-0" />}
          <span
            className={
              tab.mark === undefined && !iconsOnly
                ? "max-w-full truncate"
                : "sr-only"
            }
          >
            {tab.label()}
          </span>
          {tab.badge}
        </Link>
      ))}
    </div>
  );
};
