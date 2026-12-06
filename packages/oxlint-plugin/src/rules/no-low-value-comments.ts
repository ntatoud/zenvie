import { defineRule } from "vite-plus/lint/plugins";

// Adapted from pingdotgg/t3code's oxlint-plugin-t3code. TODO and FIXME are
// left to core's no-warning-comments.

interface Comment {
  readonly loc: {
    readonly end: { readonly column: number; readonly line: number };
    readonly start: { readonly column: number; readonly line: number };
  };
  readonly type: string;
  readonly value: string;
}

interface Group {
  readonly comments: Comment[];
  readonly lines: string[];
}

interface Check {
  readonly fails: (group: Group, context: CheckContext) => boolean;
  readonly message: string;
}

interface CheckContext {
  readonly isTypeScript: boolean;
  readonly nextLine: string;
}

const TS_FILE = /\.[cm]?tsx?$/u;

const DIRECTIVE =
  /^\s*(?:(?:oxlint|eslint)-|@ts-|@effect-diagnostics|fallow-ignore|prettier-ignore|biome-ignore|c8 |istanbul |#(?:end)?region)/u;

const DIVIDER_LINE = /^(?:[-=*#~_/+]{3,}.*|.*[-=*#~_]{3,})$/u;
const TEST_STEP = /^(?:arrange|act|assert|given|when|then)\s*[:.]?$/iu;

// `owner/repo#123` names an external tracker; a bare `#123` is our own history.
const BARE_ISSUE_REF = /(?<![\w/&#-])#[1-9]\d{1,4}(?![\w-])/u;
const CODE_SPAN = /`[^`]*`/gu;

// Past this, the reason needs cutting, not more context.
const MAX_COMMENT_LINES = 4;

// More words than this say something the name cannot.
const MAX_RESTATING_WORDS = 6;
const SHORT_WORD = 3;
const LICENSE = /^!|@license|\bcopyright\b|\bSPDX-License-Identifier\b/iu;
const JSDOC_TYPE = /^@(?:param|returns?|type|typedef)\s+\{/u;
const EMPTY_JSDOC_TAG = /^@(?:param(?:\s+\[?[\w$.]+\]?)?|returns?)$/u;

const COMMENTED_CODE =
  /^(?:(?:(?:const|let|var)\s+[\w${}[\], ]+=.*|import\s.+\sfrom\s+["'].+["']|(?:await\s+|return\s+)?[\w$.]+\(.*\)|[\w$.[\]]+\s*=\s*.+);|(?:if|for|while|switch)\s*\(.*\)\s*\{|\}(?:\s*else\s*\{)?)$/u;

const DECLARATION =
  /^\s*(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:static\s+)?(?:readonly\s+)?(?:(?:const|let|var|function\*?|class|interface|type|enum)\s+)?(?<name>[A-Za-z_$][\w$]*)\s*[?!]?\s*[:=(<{]/u;

const REEXPORT = /^\s*export\s+(?:type\s+)?(?:\*|\{)[^;]*\bfrom\b/u;

// A comment shorter than this, with none of these words, no clause after a
// colon and no number, names what the code below is instead of why.
const MAX_LABEL_WORDS = 14;

const REASON =
  /\b(?:because|since|so|why|never|only|must|otherwise|unless|until|instead|not|no|none|without|before|after|first|last|keeps?|already|else|but|though|although|avoid|prevents?|fails?|quirk|bug|workaround|adr|lock|race|order|once|always|even|still|yet|cannot)\b|n't\b|[:;\d]/iu;

const FILLER_WORDS = new Set(
  "a an the of for to in on at by with from and or is are be this that it its as get set return create new current value given whether".split(
    " "
  )
);

const stem = (word: string) =>
  word.length > SHORT_WORD ? word.replace(/(?<=[^s])s$/u, "") : word;

const words = (text: string) =>
  (text.toLowerCase().match(/[a-z0-9]+/gu) ?? []).flatMap((word) => {
    const stemmed = stem(word);
    const keep = !(FILLER_WORDS.has(word) || FILLER_WORDS.has(stemmed));

    return keep ? [stemmed] : [];
  });

const identifierWords = (name: string) =>
  words(
    name
      .replaceAll(/(?<=[a-z0-9])(?=[A-Z])/gu, " ")
      .replaceAll(/(?<=[A-Z])(?=[A-Z][a-z])/gu, " ")
  );

const commentLines = (comment: Comment) =>
  comment.value
    .split("\n")
    .map((line) => line.replace(/^\s*\*?\s?/u, "").trim())
    .filter((line) => line !== "");

const isLine = ({ comments }: Group) => comments[0]?.type === "Line";

const textOf = ({ comments }: Group) =>
  comments.map((comment) => comment.value).join("\n");

const groupComments = (comments: readonly Comment[]): Group[] => {
  const groups: Group[] = [];

  for (const comment of comments) {
    const group = groups.at(-1);
    const previous = group?.comments.at(-1);

    const continues =
      comment.type === "Line" &&
      previous?.type === "Line" &&
      previous.loc.end.line === comment.loc.start.line - 1 &&
      previous.loc.start.column === comment.loc.start.column;

    if (group && continues) {
      group.comments.push(comment);
      group.lines.push(...commentLines(comment));
    } else {
      groups.push({ comments: [comment], lines: commentLines(comment) });
    }
  }

  return groups;
};

const restatesNextName = ({ lines }: Group, { nextLine }: CheckContext) => {
  if (lines.some((line) => line.startsWith("@"))) {
    return false;
  }

  const name = DECLARATION.exec(nextLine)?.groups?.name;

  if (name === undefined) {
    return false;
  }

  const content = words(lines.join(" "));

  if (content.length === 0 || content.length > MAX_RESTATING_WORDS) {
    return false;
  }

  const nameWords = new Set(identifierWords(name));

  return content.every((word) => nameWords.has(word));
};

const isLabel = ({ lines }: Group) => {
  const text = lines.join(" ");

  return (
    words(text).length <= MAX_LABEL_WORDS &&
    !REASON.test(text) &&
    !LICENSE.test(text)
  );
};

const labelsNextDeclaration = (group: Group, { nextLine }: CheckContext) =>
  !isLine(group) &&
  !group.lines.some((line) => line.startsWith("@")) &&
  DECLARATION.test(nextLine) &&
  isLabel(group);

const CHECKS: readonly Check[] = [
  {
    fails: ({ lines }) => lines.some((line) => DIVIDER_LINE.test(line)),
    message:
      "Drop the section divider; split the file or let the code's structure show the grouping.",
  },
  {
    fails: (group) =>
      isLine(group) &&
      group.lines.length === 1 &&
      TEST_STEP.test(group.lines[0] ?? ""),
    message: "Drop the test step label.",
  },
  {
    fails: (group) =>
      BARE_ISSUE_REF.test(textOf(group).replaceAll(CODE_SPAN, "")),
    message:
      "Drop the PR or issue number; git history records it. Keep the reason.",
  },
  {
    fails: ({ lines }, { isTypeScript }) =>
      isTypeScript && lines.some((line) => JSDOC_TYPE.test(line)),
    message: "Drop the JSDoc type; TypeScript already has it.",
  },
  {
    fails: ({ lines }) => lines.some((line) => EMPTY_JSDOC_TAG.test(line)),
    message: "Drop the JSDoc tag that has no description.",
  },
  {
    fails: (group) =>
      isLine(group) && group.lines.every((line) => COMMENTED_CODE.test(line)),
    message: "Delete commented-out code; git keeps the history.",
  },
  {
    fails: restatesNextName,
    message:
      "Drop the comment; it only repeats the name below it. Say why, or say nothing.",
  },
  {
    fails: (group, { nextLine }) => REEXPORT.test(nextLine) && isLabel(group),
    message:
      "Drop the comment on a re-export; a reason belongs on the declaration it points to.",
  },
  {
    fails: labelsNextDeclaration,
    message:
      "Drop the comment; it says what the code below is, not why. Give the constraint or the reason, or say nothing.",
  },
  {
    fails: (group) =>
      group.lines.length > MAX_COMMENT_LINES && !LICENSE.test(textOf(group)),
    message: `Cut this to ${MAX_COMMENT_LINES} lines or fewer: keep the constraint, drop the background.`,
  },
];

export const noLowValueComments = defineRule({
  create(context) {
    const { sourceCode } = context;
    const isTypeScript = TS_FILE.test(context.filename);

    return {
      Program() {
        for (const group of groupComments(sourceCode.getAllComments())) {
          const [first] = group.comments;
          const last = group.comments.at(-1);

          const skip =
            first === undefined ||
            last === undefined ||
            group.lines.length === 0 ||
            group.comments.some((comment) => DIRECTIVE.test(comment.value));

          if (skip) {
            continue;
          }

          // `lines` is 0-indexed, so the comment's 1-indexed end line is the next one.
          const nextLine = sourceCode.lines[last.loc.end.line] ?? "";

          const failed = CHECKS.find((check) =>
            check.fails(group, { isTypeScript, nextLine })
          );

          if (failed) {
            context.report({
              loc: { end: last.loc.end, start: first.loc.start },
              message: failed.message,
            });
          }
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Reject comments that only repeat the code, divide sections, or narrate tests.",
    },
    type: "suggestion",
  },
});
