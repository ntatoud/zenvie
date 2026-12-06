import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { GiftMark } from "@zenvie/brand/logo";
import { buttonVariants } from "@zenvie/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@zenvie/ui/empty";

import { WinterScenery } from "#/modules/easter-egg/christmas/winter-scenery.tsx";

export const DeadEnd = ({
  back,
  className,
  description,
  icon,
  title,
}: {
  readonly back: string;
  readonly className?: string;
  readonly description: string;
  readonly icon: ReactNode;
  readonly title: string;
}) => (
  <div className="flex flex-1 flex-col justify-center">
    <WinterScenery />
    <Empty
      className={`motion-safe:animate-rise flex-none gap-6 ${className ?? ""}`}
    >
      <EmptyHeader className="gap-3">
        <div className="relative isolate mb-4">
          <div className="bg-logo-bow/20 absolute inset-0 -z-10 scale-150 rounded-full blur-2xl" />
          <GiftMark className="motion-safe:animate-float text-8xl" />
          <span className="bg-background text-foreground ring-border absolute -right-3 -bottom-2 flex size-10 items-center justify-center rounded-full shadow-md ring-1 *:size-5">
            {icon}
          </span>
        </div>
        <EmptyTitle className="text-2xl font-semibold">{title}</EmptyTitle>
        <EmptyDescription className="text-base">{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link className={buttonVariants()} to="/">
          {back}
        </Link>
      </EmptyContent>
    </Empty>
  </div>
);
