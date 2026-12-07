import { Link } from "@tanstack/react-router";

import { m } from "@zenvie/i18n/messages";

const linkClassName =
  "hover:text-foreground rounded-md px-2 py-2.5 underline-offset-4 hover:underline sm:p-0";

/**
 * "Mentions légales · Confidentialité", small and muted: under the pages with
 * no app around them, and at the bottom of the Account page. Never in the
 * signed-in tab bar or top bar.
 */
export const LegalLinks = () => (
  <nav
    aria-label={m.legal_links_label()}
    className="text-muted-foreground flex items-center text-sm whitespace-pre sm:text-xs"
  >
    <Link className={linkClassName} to="/legal">
      {m.legal_title()}
    </Link>
    <span aria-hidden>{" · "}</span>
    <Link className={linkClassName} to="/privacy">
      {m.legal_links_privacy()}
    </Link>
  </nav>
);
