/**
 * `vpr callers [base]`: a PR's Callers section, from the graphify code graph.
 * Each exported symbol at `base` (default `origin/main`) whose declaration the
 * diff touches, with its direct callers by file (open-pr, review).
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

interface Declaration {
  readonly id: string;
  readonly name: string;
  readonly line: number;
}

// 64 MiB: a whole-branch diff outgrows execFileSync's 1 MiB default.
const OUTPUT_LIMIT = 67_108_864;

const git = (...args: string[]) =>
  execFileSync("git", args, {
    encoding: "utf-8",
    maxBuffer: OUTPUT_LIMIT,
    stdio: ["ignore", "pipe", "ignore"],
  });

const SOURCE = /\.tsx?$/u;
const TEST = /\.test\.tsx?$/u;
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/u;
const FILE_HEADER = /^\+\+\+ b\/(?<file>.+)$/mu;
const HUNKS = /^@@ -\d+(?:,\d+)? \+(?<start>\d+)(?:,(?<count>\d+))? @@/gmu;

const isSource = (file: string) => SOURCE.test(file) && !TEST.test(file);

/** The symbol a node's label names, or nothing for a file's own node. */
const symbolOf = (label: string | undefined) => {
  const name = label?.replace(/\(\)$/u, "") ?? "";

  return IDENTIFIER.test(name) ? name : undefined;
};

/** `count` lines from `start`; a deletion (count 0) counts as the line after it. */
const range = (start: number, count: number) =>
  Array.from({ length: Math.max(count, 1) }, (_, index) => start + index);

/** The new-side lines the hunks of one file's diff touch. */
const sectionLines = (section: string) =>
  [...section.matchAll(HUNKS)].flatMap(({ groups }) =>
    range(Number(groups?.start), Number(groups?.count ?? "1"))
  );

/** The new-side lines the diff touches, by source file. A deleted file names none. */
const touchedLines = (base: string) =>
  new Map(
    git("diff", "--unified=0", `${base}...HEAD`)
      .split(/^diff --git /mu)
      .flatMap((section) => {
        const file = FILE_HEADER.exec(section)?.groups?.file ?? "";

        return isSource(file)
          ? [[file, new Set(sectionLines(section))] as const]
          : [];
      })
  );

const jq = (filter: string) =>
  execFileSync("jq", ["-r", filter, "graphify-out/graph.json"], {
    encoding: "utf-8",
    maxBuffer: OUTPUT_LIMIT,
  });

const graphRows = (filter: string) =>
  jq(filter)
    .split("\n")
    .filter((row) => row !== "")
    .map((row) => row.split("\t"));

// Each node as `<id>\t<label>\t<file>\t<line>`.
const NODE_ROWS = String.raw`.nodes[] | select([.id, .label, .source_file, .source_location] | all(type == "string")) | [.id, .label, .source_file, (.source_location | ltrimstr("L"))] | @tsv`;

// Each edge from code into a symbol that graphify `affected` follows (a doc
// that cites it is no caller), as
// `<caller id>\t<symbol id>\t<caller file>`.
const CALLER_ROWS = String.raw`.links[] | select(.relation | IN("calls", "indirect_call", "references", "imports", "imports_from", "dynamic_import", "re_exports", "inherits", "extends", "implements", "uses", "mixes_in", "embeds", "defines", "requires")) | select(.source_file | type == "string" and test("\\.tsx?$")) | [.source, .target, .source_file] | @tsv`;

const labels = new Map<string, string>();

/** Each file's declarations, line 1 (the file's own node) left out. */
const declarationsByFile = new Map<string, Declaration[]>();

for (const [id = "", label, file = "", line = ""] of graphRows(NODE_ROWS)) {
  const name = symbolOf(label);

  labels.set(id, label ?? "");

  if (name !== undefined && line !== "1") {
    declarationsByFile.set(file, [
      ...(declarationsByFile.get(file) ?? []),
      { id, line: Number(line), name },
    ]);
  }
}

/** Each symbol's direct callers: the caller symbols in each file, by file. */
const callersById = new Map<string, Map<string, Set<string>>>();

for (const [caller = "", id = "", file = ""] of graphRows(CALLER_ROWS)) {
  const byFile = callersById.get(id) ?? new Map<string, Set<string>>();
  const names = byFile.get(file) ?? new Set<string>();
  const name = symbolOf(labels.get(caller));

  if (name !== undefined) {
    names.add(name);
  }

  byFile.set(file, names);
  callersById.set(id, byFile);
}

const describeFile = (file: string, names: ReadonlySet<string>) => {
  if (TEST.test(file)) {
    return `tests in \`${file}\``;
  }

  const symbols = [...names].map((name) => `\`${name}\``).join(", ");

  return symbols ? `\`${file}\` (${symbols})` : `\`${file}\``;
};

const describeCallers = (id: string) => {
  const files = [...(callersById.get(id) ?? [])].toSorted(([a], [b]) =>
    a.localeCompare(b)
  );

  return files.length === 0
    ? "no callers in the graph"
    : files.map(([file, names]) => describeFile(file, names)).join("; ");
};

const exportsName = (source: string, name: string) =>
  new RegExp(`^export\\b[^=({]*\\b${name}\\b`, "mu").test(source);

const atBase = (base: string, file: string) => {
  try {
    return git("show", `${base}:${file}`);
  } catch {
    // A file the PR adds: none of its symbols existed.
    return "";
  }
};

// A line at column 0 that opens something new (not `}`, `)`, `]` or `>`) ends the
// declaration above it.
const OPENS_TOP_LEVEL = /^[^\s})\]>]/u;

/** The last line of the declaration starting at `start` (1-based), in `source` split by line. */
const endOf = (rows: readonly string[], start: number) => {
  const next = rows.findIndex(
    (row, index) => index >= start && OPENS_TOP_LEVEL.test(row)
  );

  return next === -1 ? rows.length : next;
};

/** The exported declarations of `file` that existed at `base` and whose lines the diff touches. */
const changedIn = (base: string, file: string, lines: ReadonlySet<number>) => {
  const before = atBase(base, file);
  const now = readFileSync(file, "utf-8");
  const rows = now.split("\n");

  return (declarationsByFile.get(file) ?? []).filter(
    ({ line, name }) =>
      [...lines].some(
        (touched) => touched >= line && touched <= endOf(rows, line)
      ) &&
      exportsName(before, name) &&
      exportsName(now, name)
  );
};

const base = process.argv[2] ?? "origin/main";

if (jq(".built_at_commit").trim() !== git("rev-parse", "HEAD").trim()) {
  process.stderr.write(
    "The graph is not at HEAD: run `graphify update .` first.\n"
  );
}

const lines = [...touchedLines(base)].flatMap(([file, touched]) =>
  changedIn(base, file, touched).map(
    ({ id, name, line }) =>
      `- \`${name}\` (\`${file}:${line}\`): ${describeCallers(id)}`
  )
);

process.stdout.write(
  `${lines.length === 0 ? "None: no existing export changes." : lines.join("\n")}\n`
);
