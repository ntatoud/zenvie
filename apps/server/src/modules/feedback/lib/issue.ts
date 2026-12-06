import type {
  FeedbackContext,
  FeedbackInput,
  FeedbackKind,
} from "@zenvie/contracts/feedback/feedback";

/** The issue a Feedback files on GitHub. */
export interface FeedbackIssue {
  readonly body: string;
  readonly labels: readonly string[];
  readonly title: string;
}

const TITLE_MAX_LENGTH = 60;

const TITLE_MIN_CUT = 40;

const ELLIPSIS = "…";

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });

const LABELS: Record<typeof FeedbackKind.Type, readonly string[]> = {
  bug: ["feedback", "triage", "type:bug"],
  idea: ["feedback", "triage", "type:feature"],
  other: ["feedback", "triage"],
};

const DISPLAYS: Record<typeof FeedbackContext.Type.display, string> = {
  pwa: "Installed app",
  tab: "Browser tab",
};

const titleOf = (text: string) => {
  const characters = Array.from(
    graphemes.segment(text.replaceAll(/\s+/gu, " ").trim()),
    ({ segment }) => segment
  );

  if (characters.length <= TITLE_MAX_LENGTH) {
    return characters.join("");
  }

  const cut = characters.slice(0, TITLE_MAX_LENGTH - ELLIPSIS.length);
  const space = cut.lastIndexOf(" ");

  return `${(space >= TITLE_MIN_CUT ? cut.slice(0, space) : cut).join("").trimEnd()}${ELLIPSIS}`;
};

// A zero-width space after `@`: GitHub notifies no one, and it reads the same.
const withoutMentions = (text: string) => text.replaceAll(/@(?=[\w-])/gu, "@​");

const contextOf = (context: typeof FeedbackContext.Type) =>
  [
    `- Version: ${context.version}`,
    `- Route: \`${context.route.replaceAll("`", "")}\``,
    `- Browser: ${context.browser}`,
    `- OS: ${context.os}`,
    `- Device: ${context.device}`,
    `- Locale: ${context.locale}`,
    `- Display: ${DISPLAYS[context.display]}`,
  ].join("\n");

export const feedbackIssue = ({
  context,
  kind,
  text,
}: typeof FeedbackInput.Type): FeedbackIssue => ({
  body: withoutMentions(`${text}\n\n---\n\n${contextOf(context)}`),
  labels: LABELS[kind],
  title: titleOf(text),
});
