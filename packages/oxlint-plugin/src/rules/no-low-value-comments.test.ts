import { RuleTester } from "vite-plus/lint/plugins-dev";
import { describe, it } from "vite-plus/test";

import { noLowValueComments as rule } from "#/rules/no-low-value-comments.ts";

const ConfiguredRuleTester = Object.assign(RuleTester, { describe, it });

const filename = "/repo/apps/server/src/notes.ts";

const fails = (code: string, message: string) => ({
  code,
  errors: [{ message }],
  filename,
});

const passes = (code: string) => ({ code, filename });

new ConfiguredRuleTester().run("no-low-value-comments", rule, {
  invalid: [
    fails(
      "// ---- Helpers ----\nconst a = 1;",
      "Drop the section divider; split the file or let the code's structure show the grouping."
    ),
    fails("// Arrange\nconst a = 1;", "Drop the test step label."),
    fails(
      "// Keeps the order stable (#245)\nconst a = 1;",
      "Drop the PR or issue number; git history records it. Keep the reason."
    ),
    fails(
      "/** @param {string} name the user's name */\nconst greet = (name: string) => name;",
      "Drop the JSDoc type; TypeScript already has it."
    ),
    fails(
      "/**\n * Greets.\n * @returns\n */\nconst greet = () => 1;",
      "Drop the JSDoc tag that has no description."
    ),
    fails(
      "// const old = compute();\nconst a = 1;",
      "Delete commented-out code; git keeps the history."
    ),
    fails(
      "// Get the user name\nconst getUserName = () => 1;",
      "Drop the comment; it only repeats the name below it. Say why, or say nothing."
    ),
    fails(
      "/** The queries that read the users table. */\nconst makeUserReadQueries = 1;",
      "Drop the comment; it says what the code below is, not why. Give the constraint or the reason, or say nothing."
    ),
    fails(
      "const service = {\n  /** The ids of the Owner's Friends the Audience lets in. */\n  viewersOf: () => 1,\n};",
      "Drop the comment; it says what the code below is, not why. Give the constraint or the reason, or say nothing."
    ),
    fails(
      '// Changing a Handle or a display name.\nexport { Users } from "./users.ts";',
      "Drop the comment on a re-export; a reason belongs on the declaration it points to."
    ),
    // Consecutive `//` lines count as one comment.
    fails(
      "// one\n// two\n// three\n// four\n// five\nconst a = 1;",
      "Cut this to 4 lines or fewer: keep the constraint, drop the background."
    ),
  ],
  valid: [
    passes(
      "// Neon closes idle connections after 5 minutes, so the pool stays under it.\nconst idleTimeout = 1;"
    ),
    passes(
      "/** Mounted while closed: each open starts from an empty form. */\nconst Dialog = 1;"
    ),
    passes(
      "/** Kept as epoch milliseconds, since yielded stores them so. */\nconst fromMillis = 1;"
    ),
    passes(
      '// Lives here, not in wishlists, so importing it does not cycle (ADR 0016).\nexport { friendSees } from "./friend-sees.ts";'
    ),
    passes("// owner/repo#123 tracks the upstream fix.\nconst a = 1;"),
    passes("// Matches `#123` literally.\nconst a = 1;"),
    passes("// oxlint-disable-next-line no-console\nconst a = 1;"),
    passes(
      "/** @param name The display name, never the email. */\nconst greet = (name: string) => name;"
    ),
    passes("/*! @license MIT\n * a\n * b\n * c\n * d\n */\nconst a = 1;"),
    // Two comments at different indents are not grouped.
    passes(
      "// one\n// two\nconst f = () => {\n  // three\n  // four\n  // five\n  return 1;\n};"
    ),
  ],
});
