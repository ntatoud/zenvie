import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";

/** Scrolls a table wider than its parent. A table in a `ScrollArea`, as `DataTable` is, goes without it. */
function TableContainer({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="table-container"
      className={cn("relative w-full overflow-x-auto", className)}
      {...props}
    />
  );
}

function Table({ className, ...props }: ComponentProps<"table">) {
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
      false: "[&_tr]:border-b",
      true: "[&_th]:bg-surface [&_th]:inset-shadow-edge-b sticky top-0 z-10 [&_tr]:border-b-0",
    },
  },
});

function TableHeader({
  className,
  sticky,
  ...props
}: ComponentProps<"thead"> & VariantProps<typeof tableHeaderVariants>) {
  return (
    <thead
      data-slot="table-header"
      className={cn(tableHeaderVariants({ sticky }), className)}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn(
        "transition-opacity aria-busy:opacity-60 motion-reduce:transition-none [&_tr:last-child]:border-0",
        className
      )}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: ComponentProps<"tfoot">) {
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
      hoverable: {
        false: "",
        true: "not-data-[state=selected]:hover:bg-row-hover not-data-[state=selected]:has-aria-expanded:bg-row-hover data-[state=selected]:hover:bg-row-selected-hover",
      },
      interactive: {
        false: "",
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
}: ComponentProps<"tr"> & VariantProps<typeof tableRowVariants>) {
  return (
    <tr
      data-slot="table-row"
      className={cn(tableRowVariants({ hoverable, interactive }), className)}
      {...props}
    />
  );
}

const stickyEnd =
  "sticky end-0 z-1 w-px bg-surface ltr:group-[[data-overflow-x]:not([data-at-x-end])]/scroll:shadow-edge-l rtl:group-[[data-overflow-x]:not([data-at-x-end])]/scroll:shadow-edge-r";

const stickyStart = "sticky start-(--pin-start) z-1 bg-surface";

const rowBackgrounds =
  "group-hover/row:bg-row-hover group-focus-visible/row:bg-row-hover group-has-aria-expanded/row:bg-row-hover group-data-[state=selected]/row:bg-row-selected! group-data-[state=selected]/row:group-hover/row:bg-row-selected-hover!";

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
      pinEdge: { false: "", true: pinEdgeShadow },
      shrink: { false: "", true: "w-px" },
      spans: { false: "", true: "text-center" },
      sticky: { end: stickyEnd, false: "", start: stickyStart },
    },
  }
);

function heldSide(sticky: VariantProps<typeof tableHeadVariants>["sticky"]) {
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
  VariantProps<typeof tableHeadVariants>) {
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
  VariantProps<typeof tableCellVariants>) {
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

function TableCaption({ className, ...props }: ComponentProps<"caption">) {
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
