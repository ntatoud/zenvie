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
    <div className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-y-1">
      {mark === undefined ? null : (
        <div className="col-start-1 row-start-1 mr-3 flex h-9 shrink-0 items-center">
          {mark}
        </div>
      )}
      <h1 className="font-heading col-start-2 row-start-1 text-3xl font-semibold tracking-tight text-balance break-words">
        {title}
      </h1>
      {action === undefined ? null : (
        <div className="col-start-3 row-start-1 ml-4 flex h-9 shrink-0 items-center gap-2">
          {action}
        </div>
      )}
      {description === undefined ? null : (
        <p className="text-muted-foreground col-span-2 col-start-2 text-sm text-pretty">
          {description}
        </p>
      )}
    </div>
  </header>
);
