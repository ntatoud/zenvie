import { RiAddLargeLine, RiSparkling2Fill } from "@remixicon/react";
import type { ReactNode } from "react";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@zenvie/ui/empty";

const Confetti = () => (
  <div aria-hidden className="pointer-events-none absolute inset-0">
    <RiSparkling2Fill className="text-logo-bow absolute -top-3 -right-5 size-4" />
    <span className="bg-primary/60 absolute -bottom-1 -left-5 size-2 rounded-full" />
    <span className="border-chart-4 absolute -top-2 -left-4 size-3 rounded-full border-2" />
    <RiAddLargeLine className="text-primary/70 absolute -right-6 bottom-1 size-3.5" />
    <span className="bg-logo-bow absolute top-1/2 -right-9 size-1.5 rounded-full" />
  </div>
);

/** What a list or page shows with nothing in it: an icon, why, and what to do next. */
export const EmptyState = ({
  action,
  className,
  description,
  icon,
  title,
}: {
  readonly action?: ReactNode;
  readonly className?: string;
  readonly description: string;
  readonly icon: ReactNode;
  readonly title: string;
}) => (
  <Empty className={className}>
    <EmptyHeader className="gap-2">
      <div className="relative isolate mb-4">
        <div className="bg-logo-bow/25 absolute inset-0 -z-10 scale-150 rounded-full blur-xl" />
        <Confetti />
        <div className="bg-card text-primary ring-primary/15 flex size-16 -rotate-6 items-center justify-center rounded-2xl shadow-md ring-1 *:size-7">
          {icon}
        </div>
      </div>
      <EmptyTitle className="font-semibold">{title}</EmptyTitle>
      <EmptyDescription>{description}</EmptyDescription>
    </EmptyHeader>
    {action === undefined ? null : <EmptyContent>{action}</EmptyContent>}
  </Empty>
);
