import type { ReactNode } from "react";

const CORNER = "absolute bottom-full mb-2 flex sm:mb-10";

/**
 * A public page's title. `start` and `end` float above it, on the left and on
 * the right (a Back button, Dev sign-in): the title stays put whether they
 * show or not.
 */
export const PublicPageHeader = ({
  description,
  end,
  start,
  title,
}: {
  readonly description?: string;
  readonly end?: ReactNode;
  readonly start?: ReactNode;
  readonly title: string;
}) => (
  <header className="relative flex flex-col gap-1">
    {start !== undefined && (
      <div className={`${CORNER} left-0 sm:-left-8`}>{start}</div>
    )}
    {end !== undefined && (
      <div className={`${CORNER} right-0 sm:-right-8`}>{end}</div>
    )}
    <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance">
      {title}
    </h1>
    {description !== undefined && (
      <p className="text-muted-foreground text-sm text-pretty">{description}</p>
    )}
  </header>
);
