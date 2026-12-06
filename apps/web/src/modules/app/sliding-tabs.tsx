import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "cn";
import type { CSSProperties, ReactNode } from "react";

import { isOnTab } from "#/modules/app/tabs.ts";
import type {
  ACCOUNT_TAB,
  NOTIFICATIONS_TAB,
  PAGE_TABS,
} from "#/modules/app/tabs.ts";

/**
 * `mark`, when given, stands in for the tab's icon and its label, which only a
 * screen reader reads then. `badge` sits on the icon's corner.
 */
type Tab = (
  | (typeof PAGE_TABS)[number]
  | typeof NOTIFICATIONS_TAB
  | typeof ACCOUNT_TAB
) & {
  readonly mark?: ReactNode;
  readonly badge?: ReactNode;
};

/**
 * Links, not a SegmentedControl: each tab is a page. `tab-bar-indicator`
 * places the indicator by the track's padding and gap of 1 and equal tab widths.
 */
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

  // Custom properties, the one inline style the lint allows.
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
          // Current on the pages under it too, which a Link alone does not see for `/`.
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
          {/* A long label, in some language, ends in an ellipsis rather than overflowing its tab. */}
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
