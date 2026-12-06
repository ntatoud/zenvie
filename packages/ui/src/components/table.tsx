import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

/** Scrolls a table wider than its parent. A table in a `ScrollArea`, as `DataTable` is, goes without it. */
function TableContainer({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="table-container"
      className={cn("relative w-full overflow-x-auto", className)}
      {...props}
    />
  );
}

function Table({ className, ...props }: ComponentProps<"table">): ReactElement {
  return (
    <table
      data-slot="table"
      className={cn("w-full caption-bottom text-sm", className)}
      {...props}
    />
  );
}

const tableHeaderVariants = cva("", {
  defaultVariants: { sticky: false },
  variants: {
    sticky: {
      // A border stays behind a sticky row: each cell draws its own line, and its own background over the rows.
      false: "[&_tr]:border-b",
      true: "[&_th]:bg-surface [&_th]:inset-shadow-edge-b sticky top-0 z-10 [&_tr]:border-b-0",
    },
  },
});

function TableHeader({
  className,
  sticky,
  ...props
}: ComponentProps<"thead"> &
  VariantProps<typeof tableHeaderVariants>): ReactElement {
  return (
    <thead
      data-slot="table-header"
      className={cn(tableHeaderVariants({ sticky }), className)}
      {...props}
    />
  );
}

function TableBody({
  className,
  ...props
}: ComponentProps<"tbody">): ReactElement {
  return (
    <tbody
      data-slot="table-body"
      // Busy while other rows load: the rows shown fade, as stale.
      className={cn(
        "transition-opacity aria-busy:opacity-60 motion-reduce:transition-none [&_tr:last-child]:border-0",
        className
      )}
      {...props}
    />
  );
}

function TableFooter({
  className,
  ...props
}: ComponentProps<"tfoot">): ReactElement {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "bg-muted/50 border-t font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  );
}

const tableRowVariants = cva(
  "group/row data-[state=selected]:bg-row-selected border-b transition-colors motion-reduce:transition-none",
  {
    defaultVariants: { hoverable: true, interactive: false },
    variants: {
      /** `false` for a row that holds no data, such as an empty or loading state: it does not light up. */
      hoverable: {
        false: "",
        true: "not-data-[state=selected]:hover:bg-row-hover not-data-[state=selected]:has-aria-expanded:bg-row-hover data-[state=selected]:hover:bg-row-selected-hover",
      },
      interactive: {
        false: "",
        // A row that opens something: it takes the focus, and shows it.
        true: "focus-visible:ring-ring/50 not-data-[state=selected]:focus-visible:bg-row-hover cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-inset",
      },
    },
  }
);

function TableRow({
  className,
  hoverable,
  interactive,
  ...props
}: ComponentProps<"tr"> & VariantProps<typeof tableRowVariants>): ReactElement {
  return (
    <tr
      data-slot="table-row"
      className={cn(tableRowVariants({ hoverable, interactive }), className)}
      {...props}
    />
  );
}

// A cell that stays at the end of its row while the others scroll under it: opaque, with the background its row
// would show through it. Inside a scroll area named `group/scroll` (`DataTable`'s), it draws its edge only while
// columns hide under it, on the side they come from.
const stickyEnd =
  "sticky end-0 z-1 w-px bg-surface ltr:group-[[data-overflow-x]:not([data-at-x-end])]/scroll:shadow-edge-l rtl:group-[[data-overflow-x]:not([data-at-x-end])]/scroll:shadow-edge-r";

// A cell pinned at the start of its row, at `--pin-start` from it (the width of the cells pinned before it).
const stickyStart = "sticky start-(--pin-start) z-1 bg-surface";

// The backgrounds a row shows through a cell, for an opaque one.
const rowBackgrounds =
  "group-hover/row:bg-row-hover group-focus-visible/row:bg-row-hover group-has-aria-expanded/row:bg-row-hover group-data-[state=selected]/row:bg-row-selected! group-data-[state=selected]/row:group-hover/row:bg-row-selected-hover!";

// The last cell pinned at the start draws its edge while columns hide under it.
const pinEdgeShadow =
  "ltr:group-[[data-overflow-x]:not([data-at-x-start])]/scroll:shadow-edge-r rtl:group-[[data-overflow-x]:not([data-at-x-start])]/scroll:shadow-edge-l";

const tableHeadVariants = cva(
  "text-foreground h-12 px-3 text-start align-middle font-medium whitespace-nowrap [&:has([role=checkbox])]:pe-0",
  {
    defaultVariants: {
      align: "start",
      pinEdge: false,
      shrink: false,
      spans: false,
      sticky: false,
    },
    variants: {
      align: { center: "text-center", end: "text-end", start: "" },
      /** The last of the cells pinned at the start: it draws the edge the others scroll under. */
      pinEdge: { false: "", true: pinEdgeShadow },
      /** As narrow as its content: a checkbox, the actions of a row. */
      shrink: { false: "", true: "w-px" },
      spans: { false: "", true: "text-center" },
      sticky: { end: stickyEnd, false: "", start: stickyStart },
    },
  }
);

// `false` would show in the DOM as `data-sticky="false"`, which a `data-sticky` selector matches.
function heldSide(
  sticky: VariantProps<typeof tableHeadVariants>["sticky"]
): "start" | "end" | null {
  if (sticky === "start" || sticky === "end") {
    return sticky;
  }

  return null;
}

function TableHead({
  className,
  sticky,
  pinEdge,
  shrink,
  align,
  spans,
  ...props
}: Omit<ComponentProps<"th">, "align"> &
  VariantProps<typeof tableHeadVariants>): ReactElement {
  return (
    <th
      data-slot="table-head"
      data-sticky={heldSide(sticky)}
      className={cn(
        tableHeadVariants({ align, pinEdge, shrink, spans, sticky }),
        className
      )}
      {...props}
    />
  );
}

const tableCellVariants = cva(
  "p-3 align-middle whitespace-nowrap [&:has([role=checkbox])]:pe-0",
  {
    defaultVariants: {
      align: "start",
      pinEdge: false,
      shrink: false,
      sticky: false,
      tone: "default",
      wrap: false,
    },
    variants: {
      align: { center: "text-center", end: "text-end tabular-nums", start: "" },
      pinEdge: { false: "", true: pinEdgeShadow },
      shrink: { false: "", true: "w-px" },
      sticky: {
        end: `${stickyEnd} ${rowBackgrounds}`,
        false: "",
        start: `${stickyStart} ${rowBackgrounds}`,
      },
      tone: { default: "", muted: "text-muted-foreground" },
      /** `true` for prose: the text wraps rather than widening the column. */
      wrap: { false: "", true: "whitespace-normal" },
    },
  }
);

function TableCell({
  className,
  sticky,
  pinEdge,
  shrink,
  align,
  wrap,
  tone,
  ...props
}: Omit<ComponentProps<"td">, "align"> &
  VariantProps<typeof tableCellVariants>): ReactElement {
  return (
    <td
      data-slot="table-cell"
      data-sticky={heldSide(sticky)}
      className={cn(
        tableCellVariants({ align, pinEdge, shrink, sticky, tone, wrap }),
        className
      )}
      {...props}
    />
  );
}

function TableCaption({
  className,
  ...props
}: ComponentProps<"caption">): ReactElement {
  return (
    <caption
      data-slot="table-caption"
      className={cn("text-muted-foreground mt-4 text-sm", className)}
      {...props}
    />
  );
}

export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
};
