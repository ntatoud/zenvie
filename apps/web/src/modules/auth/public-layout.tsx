import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Logo } from "@zenvie/brand/logo";
import { m } from "@zenvie/i18n/messages";

import { Backdrop } from "#/modules/app/backdrop.tsx";
import { useChristmasTheme } from "#/modules/easter-egg/christmas/use-christmas-theme.ts";
import { LegalLinks } from "#/modules/legal/legal-links.tsx";
import { LanguageSwitcher } from "#/modules/preferences/language-switcher.tsx";

const WIDTHS = {
  narrow: "max-w-sm",
  screen: "max-w-sm md:max-w-5xl",
  wide: "max-w-2xl",
} as const;

const JUSTIFY = {
  narrow: "justify-center",
  screen: "justify-center",
  wide: "justify-start",
} as const;

// As tall as the Christmas theme's bank of snow (`winter.tsx`), so the content ends above it.
const ABOVE_SNOW_BANK = "pb-14 sm:pb-20";

const FRAME =
  "sm:bg-card/80 sm:max-w-md sm:rounded-3xl sm:border sm:p-8 sm:shadow-xl sm:backdrop-blur-md";

/**
 * The pages with no app around them (Sign-in, Sign-up, an Invite link): the
 * logo and the Language switcher above a column, centred, over the
 * `Backdrop`, and the legal links under it.
 */
export const PublicLayout = ({
  children,
  fill = false,
  framed = true,
  legalLinks = true,
  width = "narrow",
}: {
  readonly children: ReactNode;
  /** The column takes the height left under the header, for a page that spreads over the screen. */
  readonly fill?: boolean;
  /** In a card from `sm`; a dead end stands on the page without one. */
  readonly framed?: boolean;
  /** Off on the legal pages themselves, which would link to themselves. */
  readonly legalLinks?: boolean;
  /**
   * `wide` for a page of text, which a form's column would cramp; it starts at
   * the top, as a page of text reads. `screen`: a phone's column, then the
   * width of the app's top bar from `md`, for a page laid out in columns there.
   */
  readonly width?: "narrow" | "screen" | "wide";
}) => {
  const christmas = useChristmasTheme();

  return (
    <div
      className={`relative isolate flex min-h-dvh flex-col ${christmas ? ABOVE_SNOW_BANK : ""}`}
    >
      <Backdrop />
      {/* From `md`, as wide as the app's top bar (`AppLayout`), so the logo stays put on signing in. */}
      <header className="pt-safe-4 md:pt-safe">
        <div className="px-safe-6 mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 md:h-16">
          <Link className="rounded-md" to="/">
            <Logo className="text-2xl" label={m.common_app_name()} />
          </Link>
          <LanguageSwitcher />
        </div>
      </header>
      <main
        className={`px-safe-4 flex flex-1 flex-col pt-8 ${JUSTIFY[width]} ${legalLinks ? "" : "pb-safe-8"}`}
      >
        <div
          className={`motion-safe:animate-rise mx-auto flex w-full flex-col gap-6 ${WIDTHS[width]} ${framed ? FRAME : ""} ${fill ? "flex-1" : ""}`}
        >
          {children}
        </div>
      </main>
      {legalLinks && (
        <footer className="px-safe-4 pb-safe-6 flex justify-center pt-8">
          <LegalLinks />
        </footer>
      )}
    </div>
  );
};
