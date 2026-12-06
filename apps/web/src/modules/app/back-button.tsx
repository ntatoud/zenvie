import { RiArrowLeftLine } from "@remixicon/react";
import { createLink, useCanGoBack, useRouter } from "@tanstack/react-router";
import type { ComponentProps, MouseEvent } from "react";

import { m } from "@zenvie/i18n/messages";
import { buttonVariants } from "@zenvie/ui/button";

type BackAnchorProps = Omit<
  ComponentProps<"a">,
  "aria-label" | "children" | "className"
> & {
  /** The page `to` opens, for a screen reader; going back, it is named Back. */
  readonly label: string;
  /** Shows `label` next to the arrow; it stays `label` going back, or it would flash. */
  readonly withText?: boolean;
};

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !(event.metaKey || event.altKey || event.ctrlKey || event.shiftKey);

const BackAnchor = ({
  href,
  label,
  onClick,
  withText = false,
  ...props
}: BackAnchorProps) => {
  const canGoBack = useCanGoBack();
  const { history } = useRouter();

  const goBack = (event: MouseEvent<HTMLAnchorElement>) => {
    if (canGoBack && isPlainClick(event)) {
      event.preventDefault();
      history.back();
    }

    onClick?.(event);
  };

  const arrowName = canGoBack ? m.common_back() : label;

  return (
    <a
      {...props}
      aria-label={withText ? undefined : arrowName}
      href={href}
      className={buttonVariants({
        className: withText ? "-ml-2 self-start" : "-ml-2",
        size: withText ? "sm" : "icon-sm",
        variant: "ghost",
      })}
      onClick={goBack}
    >
      <RiArrowLeftLine
        aria-hidden
        className={withText ? "size-4" : "size-5"}
        data-icon={withText ? "inline-start" : undefined}
      />
      {withText && label}
    </a>
  );
};

/** An arrow back to the previous page, or to `to` when this tab's history has none. */
export const BackButton = createLink(BackAnchor);
