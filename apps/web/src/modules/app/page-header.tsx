import type { ReactNode } from "react";

/**
 * The heading of a page of the app: its title, a line under it, a way back on
 * its left and actions on its right, both level with the title's first line
 * however long it wraps. A `mark` before the title sits on its first line too,
 * the line under the title starting below the title, not the mark.
 */
export const PageHeader = ({
  action,
  back,
  description,
  mark,
  title,
}: {
  readonly action?: ReactNode;
  readonly back?: ReactNode;
  readonly description?: ReactNode;
  readonly mark?: ReactNode;
  readonly title: string;
}) => (
  <header className="flex items-start gap-1">
    {back === undefined ? null : (
      <div className="flex h-9 shrink-0 items-center">{back}</div>
    )}
    <div className="flex min-w-0 flex-1 items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        {mark === undefined ? null : (
          <div className="flex h-9 shrink-0 items-center">{mark}</div>
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance break-words">
            {title}
          </h1>
          {description === undefined ? null : (
            <p className="text-muted-foreground text-sm text-pretty">
              {description}
            </p>
          )}
        </div>
      </div>
      {action === undefined ? null : (
        // As tall as the title's first line, so an action of any height up to it centres on that line.
        <div className="flex h-9 shrink-0 items-center gap-2">{action}</div>
      )}
    </div>
  </header>
);
