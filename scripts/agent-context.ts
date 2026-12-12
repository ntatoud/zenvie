import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const BUDGET = "agent-context.json";

const ROOT_DOCS = new Set(["AGENTS.md", "CLAUDE.md"]);

const ON_DEMAND = /^(?:\.agents\/skills|factory)\/.+\.md$/u;

const SKILLS = ".agents/skills";

const DESCRIPTION = /^description:\s*(?<text>.*(?:\n[ \t]+.*)*)/mu;

const bytes = (text: string) => Buffer.byteLength(text, "utf-8");

const read = (file: string) => readFileSync(file, "utf-8");

const size = (file: string) => bytes(read(file));

const sum = (files: readonly string[], measure: (file: string) => number) =>
  files.reduce((total, file) => total + measure(file), 0);

const invocableDescription = (file: string) => {
  const text = read(file);

  if (/^disable-model-invocation:\s*true$/mu.test(text)) {
    return 0;
  }

  return bytes(DESCRIPTION.exec(text)?.groups?.text ?? "");
};

const measure = () => {
  const files = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard"],
    { encoding: "utf-8" }
  ).split("\n");

  return {
    alwaysLoadedBytes:
      sum(
        files.filter((file) => ROOT_DOCS.has(file)),
        size
      ) +
      sum(
        readdirSync(SKILLS)
          .map((skill) => `${SKILLS}/${skill}/SKILL.md`)
          .filter((file) => existsSync(file)),
        invocableDescription
      ),
    areaDocsBytes: sum(
      files.filter((file) => file.endsWith("/AGENTS.md")),
      size
    ),
    onDemandBytes: sum(
      files.filter((file) => ON_DEMAND.test(file)),
      size
    ),
  };
};

const measured = `${JSON.stringify(measure(), null, 2)}\n`;

if (process.argv.includes("--write")) {
  writeFileSync(BUDGET, measured);
} else if (read(BUDGET) !== measured) {
  console.error(
    `${BUDGET} differs from the agent text it measures: run \`vpr agent-context --write\` and commit it.`
  );
  process.exitCode = 1;
}
