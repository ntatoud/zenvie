import type { FeedbackContext } from "@zenvie/contracts/feedback/feedback";
import { getLocale } from "@zenvie/i18n/runtime";

import { parseUserAgent } from "#/modules/feedback/user-agent.ts";
import { isStandalone } from "#/modules/pwa/install-prompt.ts";

const NO_VERSION = "unknown";

/**
 * Where a Feedback is sent from, read in the browser when it is sent:
 * `route` is the pattern of the page, as `/wishlists/$id`, never its URL.
 */
export const feedbackContext = (route: string) =>
  ({
    ...parseUserAgent(navigator.userAgent, navigator.maxTouchPoints),
    display: isStandalone() ? "pwa" : "tab",
    locale: getLocale(),
    route,
    version: globalThis.__APP_VERSION__ ?? NO_VERSION,
  }) satisfies typeof FeedbackContext.Type;
