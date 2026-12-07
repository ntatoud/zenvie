import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps, MouseEvent, MouseEventHandler } from "react";

import { buttonVariants } from "@zenvie/ui/button";

function linkProps(
  disabled: boolean,
  href: string | undefined,
  onClick: MouseEventHandler<HTMLAnchorElement> | undefined
) {
  if (!disabled) {
    return { href, onClick };
  }

  return {
    "aria-disabled": true,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
    },
    role: "link",
  };
}

export function AnchorButton({
  className,
  variant,
  size,
  disabled = false,
  href,
  onClick,
  children,
  ...props
}: ComponentProps<"a"> &
  VariantProps<typeof buttonVariants> & { disabled?: boolean }) {
  return (
    <a
      data-slot="button"
      className={cn(buttonVariants({ size, variant }), className)}
      {...props}
      {...linkProps(disabled, href, onClick)}
    >
      <span className="flex min-w-0 flex-1 items-center justify-center">
        {children}
      </span>
    </a>
  );
}
