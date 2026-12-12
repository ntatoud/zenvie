import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

/**
 * The link between Sign-in and Sign-up: it keeps where to land once signed in,
 * and replaces the page it leaves, so history holds one of the two.
 */
export const SwitchPageLink = ({
  children,
  prompt,
  redirect = "/",
  to,
}: {
  readonly children: ReactNode;
  readonly prompt: string;
  readonly redirect?: string;
  readonly to: "/sign-in" | "/sign-up";
}) => (
  <p className="text-muted-foreground text-sm">
    {prompt}{" "}
    <Link
      className="text-foreground hover:text-primary underline underline-offset-4 transition-colors"
      replace
      search={{ redirect }}
      to={to}
    >
      {children}
    </Link>
  </p>
);
