/**
 * `vpr tolerated`: every suppression in the code must match `tolerated.ts`,
 * per file and rule, both ways, and their total must equal its `LIMIT`.
 * `@ts-expect-error` counts only outside tests, where it asserts a type error.
 * Only comments count: a directive quoted in a string is no suppression.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import { parseSync } from "oxc-parser";

import { LIMIT, TOLERATED } from "../tolerated.ts";

/** Rule → how many, per file. */
type Counts = ReadonlyMap<string, ReadonlyMap<string, number>>;

const LEDGER = "tolerated.ts";

const SELF = "scripts/check-tolerated.ts";

const SOURCE = /\.(?:[cm]?[jt]sx?)$/u;

const TEST = /\.test\.tsx?$/u;

/** A kind of suppression: its pattern, and the rules one match turns off. */
interface Marker {
  readonly pattern: RegExp;
  readonly rules: (match: RegExpExecArray, file: string) => readonly string[];
}

/** `a, b -- why` → `["a", "b"]`; none listed turns every rule off: `*`. */
const listedRules = (listed: string): readonly string[] => {
  const [before = ""] = listed.split(/\s--\s|\*\//u);

  const rules = before
    .split(",")
    .map((rule) => rule.trim())
    .filter((rule) => rule !== "");

  return rules.length === 0 ? ["*"] : rules;
};

const MARKERS: readonly Marker[] = [
  {
    pattern: /(?:oxlint|eslint)-disable(?:-next-line|-line)?(?<rules>[^\n]*)/gu,
    rules: (match) => listedRules(match.groups?.rules ?? ""),
  },
  {
    // `-end` closes a `-start`: only the opening counts.
    pattern: /fallow-ignore(?:-next-line|-start|-file)?\s+(?<kind>[\w-]+)/gu,
    rules: (match) => [`fallow/${match.groups?.kind ?? ""}`],
  },
  {
    pattern: /@ts-(?<directive>ignore|nocheck)\b/gu,
    rules: (match) => [`ts-${match.groups?.directive ?? ""}`],
  },
  {
    pattern: /@ts-expect-error\b/gu,
    rules: (_match, file) => (TEST.test(file) ? [] : ["ts-expect-error"]),
  },
  {
    pattern: /(?<tool>prettier|oxfmt|biome)-ignore\b/gu,
    rules: (match) => [`${match.groups?.tool ?? ""}-ignore`],
  },
  {
    pattern: /\b(?<tool>c8|v8|istanbul) ignore\b/gu,
    rules: (match) => [`${match.groups?.tool ?? ""}-ignore`],
  },
];

const tally = (rules: readonly string[]): ReadonlyMap<string, number> => {
  const counts = new Map<string, number>();

  for (const rule of rules) {
    counts.set(rule, (counts.get(rule) ?? 0) + 1);
  }

  return counts;
};

const rulesIn = (file: string): readonly string[] => {
  const { comments } = parseSync(file, readFileSync(file, "utf-8"));
  const text = comments.map((comment) => comment.value).join("\n");

  return MARKERS.flatMap(({ pattern, rules }) =>
    [...text.matchAll(pattern)].flatMap((match) => rules(match, file))
  );
};

const codeCounts = (): Counts => {
  // A generated file's tool writes its suppressions; no one reviews them.
  const files = execFileSync("git", ["ls-files"], { encoding: "utf-8" })
    .split("\n")
    .filter(
      (file) => SOURCE.test(file) && !file.endsWith(".gen.ts") && file !== SELF
    );

  return new Map(
    files
      .map((file) => [file, tally(rulesIn(file))] as const)
      .filter(([, rules]) => rules.size > 0)
  );
};

const listedCounts: Counts = new Map(
  Object.entries(TOLERATED).map(([file, rules]) => [
    file,
    new Map(Object.entries(rules)),
  ])
);

const countIn = (counts: ReadonlyMap<string, number>, rule: string) =>
  counts.get(rule) ?? 0;

const ruleProblems = (
  where: string,
  inCode: number,
  allowed: number
): readonly string[] => {
  if (inCode > allowed) {
    return [
      `${where}: ${inCode} in the code, ${allowed} tolerated. Fix it, or list it in ${LEDGER} for review.`,
    ];
  }

  return inCode < allowed
    ? [`${where}: ${inCode} in the code, ${allowed} listed. Lower ${LEDGER}.`]
    : [];
};

const fileProblems = (
  file: string,
  found: ReadonlyMap<string, number>,
  listed: ReadonlyMap<string, number>
): readonly string[] =>
  [...new Set([...found.keys(), ...listed.keys()])]
    .toSorted()
    .flatMap((rule) =>
      ruleProblems(
        `${file} ${rule}`,
        countIn(found, rule),
        countIn(listed, rule)
      )
    );

const limitProblems = (total: number): readonly string[] => {
  if (total > LIMIT) {
    return [
      `${total} suppressions, over the LIMIT of ${LIMIT} in ${LEDGER}. Fix one; only a human raises the LIMIT.`,
    ];
  }

  return total < LIMIT
    ? [`${total} suppressions: lower LIMIT in ${LEDGER} to ${total}.`]
    : [];
};

const empty: ReadonlyMap<string, number> = new Map();

const code = codeCounts();

const total = [...code.values()]
  .flatMap((rules) => [...rules.values()])
  .reduce((sum, count) => sum + count, 0);

const problems = [
  ...[...new Set([...code.keys(), ...listedCounts.keys()])]
    .toSorted()
    .flatMap((file) =>
      fileProblems(
        file,
        code.get(file) ?? empty,
        listedCounts.get(file) ?? empty
      )
    ),
  ...limitProblems(total),
];

for (const problem of problems) {
  console.error(problem);
}

process.exitCode = problems.length === 0 ? 0 : 1;
