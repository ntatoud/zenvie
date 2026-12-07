import { mergeProps, renderElement } from "@ui-sdk/react/primitive";
import type { PartProps } from "@ui-sdk/react/primitive";
import { cn } from "cn";

/**
 * The card the app draws its rows in, one under the other with a line between: a list (`ul`) unless `render` gives
 * another element. Every card of rows uses it, so they all look alike.
 */
function ListCard({
  className,
  render,
  ...props
}: Omit<PartProps<"ul">, "className"> & {
  className?: string | undefined;
}) {
  return renderElement(
    "ul",
    mergeProps(
      {
        className: cn(
          "bg-card divide-y overflow-hidden rounded-2xl border",
          className
        ),
        "data-slot": "list-card",
      },
      props
    ),
    render
  );
}

export { ListCard };
