/**
 * The "Deploy prod" T3 Code script, run alone as a copy, so it stays one file:
 * tags origin/main vX.Y.Z, then fires the "manual-prod" build hook. The tag
 * goes first, so a failed build burns its number. Only a human ships: it
 * refuses a missing terminal or an agent's shell, and waits for the typed tag.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";

/** Netlify's id of the zenvie site, whose build hooks the script reads. */
const SITE = "02d82794-398e-4747-ab50-f01513d2b217";

const HOOK = "manual-prod";

const FIRST = "0.1.0";

const VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u;

/** `feat:`, `feat(scope):`, `feat!:`. */
const FEAT = /^feat(?:\([^)]*\))?!?:/u;

/** A commit as one line: short hash, then subject. */
const COMMIT_LINE = "--format=%h %s";

const DEPLOYS = "https://app.netlify.com/projects/zenvie/deploys";

/** Set in the shell of a coding agent: Claude Code, Codex. */
const AGENT_ENV = ["CLAUDECODE", "CODEX_SANDBOX", "CODEX_THREAD_ID"];

/** The exit code of a run Ctrl-C stopped. */
const INTERRUPTED = 130;

/* Release notes: Claude rewrites the feat and fix commits for the people who use Zenvie, the publisher edits the draft. */

const REPO = "ntatoud/zenvie";

/** `feat(scope)!: subject (#12) (#34)`: the type, then the subject without its PR numbers. */
const USER_FACING =
  /^(?:feat|fix)(?:\([^)]*\))?!?:\s*(?<subject>.+?)(?:\s*\(#\d+\))*$/u;

/** A commit body past it says little more to a user: PR evidence, screenshots, test runs. */
const BODY_LIMIT = 1500;

const CLAUDE_TIMEOUT = 180_000;

const NOTHING_VISIBLE =
  "Behind-the-scenes improvements: nothing changes on screen.";

const FIRST_RELEASE = "The first release of Zenvie.";

const PROMPT = `You write the release notes of Zenvie, a web app where people keep Wishlists and share them with Friends and Circles; Friends can add Secret Wishes the owner never sees.

Below are the commits of this release (subject, then body), written by and for developers. Turn them into release notes for the people who use the app:
- Plain words, the user's point of view: what they can now do, or what works better. No code, file, component, endpoint, test or issue names.
- Leave out what no user sees: developer tooling, dev-only sign-in, CI, tests, refactors, seed data.
- Name things with the words the app shows, in its message catalogs below (English, then French).
- Markdown: a "### New" list, then a "### Fixed" list, one short line per item, merging commits that make one change. Drop an empty list.
- Then the same notes in French, under "## Français", with "### Nouveautés" and "### Corrections".
- If nothing is visible to users, write only: ${NOTHING_VISIBLE}

Answer with the Markdown alone, no preamble.`;

interface Commit {
  readonly subject: string;
  readonly body: string;
}

/** The feat and fix commits of `range`, the only ones a user may notice. */
const userFacingCommits = (range: string): readonly Commit[] =>
  execFileSync("git", ["log", "--format=%s%x1f%b%x1e", range], {
    encoding: "utf-8",
  })
    .split("\u001E")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map((entry) => {
      const [subject = "", body = ""] = entry.split("\u001F");

      return { body: body.trim().slice(0, BODY_LIMIT), subject };
    })
    .filter(({ subject }) => USER_FACING.test(subject));

/** Claude's draft, or undefined when the `claude` CLI is missing or fails. */
const claudeDraft = (
  commits: readonly Commit[],
  head: string
): string | undefined => {
  const catalogs = ["en", "fr"]
    .map((locale) =>
      git("show", `${head}:packages/i18n/messages/${locale}.json`)
    )
    .join("\n\n");

  const log = commits
    .map(({ subject, body }) => `${subject}\n${body}`)
    .join("\n\n---\n\n");

  const result = spawnSync(
    "claude",
    ["-p", "--tools", "", "--no-session-persistence"],
    {
      encoding: "utf-8",
      input: `${PROMPT}\n\n# Message catalogs\n\n${catalogs}\n\n# Commits\n\n${log}`,
      timeout: CLAUDE_TIMEOUT,
    }
  );

  const draft = result.status === 0 ? result.stdout.trim() : "";

  return draft === "" ? undefined : draft;
};

/** Without Claude: the commit subjects, sorted into New and Fixed. */
const subjectsDraft = (commits: readonly Commit[]): string => {
  const section = (heading: string, type: string): string[] => {
    const items = commits.flatMap(({ subject }) => {
      const text = USER_FACING.exec(subject)?.groups?.subject;

      return subject.startsWith(type) && text !== undefined
        ? [`- ${text.charAt(0).toUpperCase()}${text.slice(1)}`]
        : [];
    });

    return items.length === 0 ? [] : [[heading, ...items].join("\n")];
  };

  return [...section("### New", "feat"), ...section("### Fixed", "fix")].join(
    "\n\n"
  );
};

/** The draft notes of the commits in `range`; undefined `range` is the first release. */
const draft = (range: string | undefined): string => {
  if (range === undefined) {
    return FIRST_RELEASE;
  }

  const commits = userFacingCommits(range);

  if (commits.length === 0) {
    return NOTHING_VISIBLE;
  }

  console.log("Claude drafts the release notes...");

  const [, head = "HEAD"] = range.split("..");

  return claudeDraft(commits, head) ?? subjectsDraft(commits);
};

/** Opens `file` in git's editor; spawnSync blocks, so the editor has the terminal alone. */
const edit = (file: string): void => {
  const editor = execFileSync("git", ["var", "GIT_EDITOR"], {
    encoding: "utf-8",
  }).trim();

  spawnSync("sh", ["-c", `${editor} "$1"`, editor, file], {
    stdio: "inherit",
  });
};

/**
 * Drafts the notes of `tag` from the commits in `range`, opens them in the
 * editor, and returns the file they are saved in, or undefined once emptied.
 */
const writeReleaseNotes = (
  tag: string,
  range: string | undefined
): string | undefined => {
  const file = path.join(tmpdir(), `zenvie-${tag}-notes.md`);
  writeFileSync(file, `${draft(range)}\n`);
  console.log(
    `Release notes of ${tag}, for the people who use Zenvie: edit them, save, close the editor. Empty them to publish none.`
  );
  edit(file);
  const notes = readFileSync(file, "utf-8").trim();

  if (notes === "") {
    console.log("No release notes: none will be published.");

    return undefined;
  }

  console.log(`\n${notes}\n`);

  return file;
};

/** Whether `tag` has its GitHub Release. */
const hasRelease = (tag: string): boolean =>
  spawnSync("gh", ["release", "view", tag, "--repo", REPO], {
    stdio: "ignore",
  }).status === 0;

/**
 * Publishes the notes in `file`, if any, as the GitHub Release of `tag`,
 * already on origin. A failure only warns: production is already building.
 */
const publishReleaseNotes = (tag: string, file: string | undefined): void => {
  if (file === undefined) {
    return;
  }

  const args = [
    "release",
    "create",
    tag,
    "--repo",
    REPO,
    "--verify-tag",
    "--title",
    tag,
    "--notes-file",
    file,
  ];

  const result = spawnSync("gh", args, { encoding: "utf-8" });

  console.log(
    result.status === 0
      ? `Release notes of ${tag}: ${result.stdout.trim()}`
      : `Could not publish the release notes (${result.stderr.trim()}). Publish them with: gh ${args.join(" ")}`
  );
};

/** Ends the run with its message and exit code 1. */
class StopError extends Error {
  override readonly name = "StopError";
}

const run = (command: string, args: readonly string[]): string =>
  execFileSync(command, args, {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const git = (...args: readonly string[]): string => run("git", args);

/** The git command's output, or undefined when it exits non-zero. */
const gitOrUndefined = (...args: readonly string[]): string | undefined => {
  try {
    return git(...args);
  } catch {
    return undefined;
  }
};

/** Whether the git command exits 0. */
const gitSucceeds = (...args: readonly string[]): boolean =>
  gitOrUndefined(...args) !== undefined;

const input = createInterface({ input: process.stdin });

const lines = input[Symbol.asyncIterator]();

const ask = async (prompt: string): Promise<string> => {
  process.stdout.write(prompt);
  const line = await lines.next();

  if (line.done === true) {
    throw new StopError("No answer on stdin.");
  }

  return line.value.trim();
};

/** Stops unless a human runs the script: a terminal on both ends, no agent's shell. */
const ensureHuman = (): void => {
  const agent = AGENT_ENV.find((name) => process.env[name] !== undefined);

  if (agent !== undefined) {
    throw new StopError(
      `Deploy prod ships production: an agent never runs it (${agent} is set). Ask the human to run "Deploy prod".`
    );
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new StopError(
      'Deploy prod ships production: run it yourself, in a terminal (the "Deploy prod" T3 Code script).'
    );
  }
};

/** The last gate: the publisher types the tag itself, so no default answer ships. */
const confirmShip = async (tag: string): Promise<void> => {
  const typed = await ask(`Type ${tag} to ship it to production: `);

  if (typed !== tag) {
    throw new StopError("Cancelled: nothing tagged, nothing shipped.");
  }
};

interface BuildHook {
  readonly title: string;
  readonly url: string;
}

/** An object with a title and a url, of any type. */
const hasHookKeys = (
  value: unknown
): value is { readonly title: unknown; readonly url: unknown } =>
  typeof value === "object" &&
  value !== null &&
  "title" in value &&
  "url" in value;

const isBuildHook = (value: unknown): value is BuildHook =>
  hasHookKeys(value) &&
  typeof value.title === "string" &&
  typeof value.url === "string";

/** Stops before anything ships when gh could not publish the release notes after it. */
const ensureGh = (): void => {
  if (spawnSync("gh", ["auth", "status"], { stdio: "ignore" }).status !== 0) {
    throw new StopError(
      "The gh CLI publishes the release notes: install it and run gh auth login."
    );
  }
};

const hookUrl = (): string => {
  const missing = new StopError(
    `No "${HOOK}" build hook on the zenvie site (or netlify CLI not logged in).`
  );

  let hooks: unknown;

  try {
    const data = JSON.stringify({ site_id: SITE });
    hooks = JSON.parse(
      run("netlify", ["api", "listSiteBuildHooks", "--data", data])
    );
  } catch {
    throw missing;
  }

  const hook = Array.isArray(hooks)
    ? hooks.filter(isBuildHook).find(({ title }) => title === HOOK)
    : undefined;

  if (hook === undefined) {
    throw missing;
  }

  return hook.url;
};

/** The latest vX.Y.Z tag on `head`; `v1.2.3-rc1` and the like do not count. */
const lastTag = (head: string): string | undefined =>
  gitOrUndefined(
    "describe",
    "--tags",
    "--abbrev=0",
    "--match",
    "v[0-9]*.[0-9]*.[0-9]*",
    "--exclude",
    "v*-*",
    head
  );

/** A feat since `last` gives a minor, anything else a patch; never a major. */
const bump = (last: string, subjects: readonly string[]): string => {
  const [major = 0, minor = 0, patch = 0] = last
    .slice(1)
    .split(".")
    .map(Number);

  return subjects.some((subject) => FEAT.test(subject))
    ? `${major}.${minor + 1}.0`
    : `${major}.${minor}.${patch + 1}`;
};

/** The hook builds the branch's tip, not a commit: stop when main moved since the fetch, or the build would ship a commit its tag does not point at. */
const ensureMainUnmoved = (head: string): void => {
  const [tip] = git("ls-remote", "origin", "refs/heads/main").split("\t");

  if (tip !== head) {
    throw new StopError("origin/main moved while you answered: run it again.");
  }
};

const fireBuildHook = async (hook: string, tag: string): Promise<void> => {
  const response = await fetch(`${hook}?trigger_title=deploy+${tag}`, {
    body: "{}",
    method: "POST",
  });

  if (!response.ok) {
    throw new StopError(
      `The build hook answered ${response.status}: ${tag} is tagged but not built. Run it again to build it.`
    );
  }

  console.log(`Production build of ${tag} started: ${DEPLOYS}`);
};

/** The notes of a tag left without them by a failed run, from the tag before it. */
const missingNotes = (tag: string): string | undefined => {
  if (hasRelease(tag)) {
    return undefined;
  }

  const previous = lastTag(`${tag}^`);

  return writeReleaseNotes(
    tag,
    previous === undefined ? undefined : `${previous}..${tag}`
  );
};

/** A failed hook call or build leaves the tag up with nothing shipped: build it again. */
const rebuild = async (
  hook: string,
  head: string,
  last: string
): Promise<void> => {
  console.log(`origin/main is already ${last}: nothing new to tag.`);

  if (!gitSucceeds("ls-remote", "--exit-code", "origin", `refs/tags/${last}`)) {
    throw new StopError(
      `${last} is not on origin: delete it (git tag -d ${last}) and run it again.`
    );
  }

  const notes = missingNotes(last);
  await confirmShip(last);
  ensureMainUnmoved(head);
  await fireBuildHook(hook, last);
  publishReleaseNotes(last, notes);
};

/** Prints what ships since `last`, and suggests its version. */
const showAndSuggest = (head: string, last: string | undefined): string => {
  if (last === undefined) {
    console.log("No version tag yet.");

    return FIRST;
  }

  console.log(`Since ${last}:`);
  console.log(
    git("log", COMMIT_LINE, `${last}..${head}`)
      .split("\n")
      .map((commit) => `  ${commit}`)
      .join("\n")
  );

  return bump(last, git("log", "--format=%s", `${last}..${head}`).split("\n"));
};

const chosenTag = async (head: string, suggested: string): Promise<string> => {
  console.log(
    "Enter takes the suggested version; type another to override it, Ctrl-C to cancel."
  );
  const commit = git("log", "-1", COMMIT_LINE, head);

  const answer = await ask(
    `Deploy origin/main (${commit}) to production as version [${suggested}]: `
  );

  const version = (answer === "" ? suggested : answer).replace(/^v/u, "");

  if (!VERSION.test(version)) {
    throw new StopError(`Not a version (X.Y.Z): ${version}`);
  }

  const tag = `v${version}`;

  if (gitSucceeds("rev-parse", "-q", "--verify", `refs/tags/${tag}`)) {
    throw new StopError(`${tag} already exists.`);
  }

  return tag;
};

/** A tag left local would become the next run's last version: it is dropped unless the push lands. */
const pushTag = (tag: string, head: string): void => {
  const drop = () => gitSucceeds("tag", "-d", tag);

  const interrupted = () => {
    drop();
    process.exit(INTERRUPTED);
  };

  process.once("SIGINT", interrupted);
  git("tag", "-a", tag, "-m", tag, head);

  try {
    git("push", "-q", "origin", `refs/tags/${tag}`);
  } catch {
    drop();
    throw new StopError(`Could not push ${tag}.`);
  } finally {
    process.off("SIGINT", interrupted);
  }

  console.log(
    `Tagged ${tag} on ${git("rev-parse", "--short", head)} and pushed it.`
  );
};

const deploy = async (): Promise<void> => {
  ensureHuman();
  ensureGh();
  const hook = hookUrl();
  git("fetch", "-q", "--tags", "origin", "main");
  const head = git("rev-parse", "origin/main");
  const last = lastTag(head);

  if (
    last !== undefined &&
    git("rev-list", "--count", `${last}..${head}`) === "0"
  ) {
    await rebuild(hook, head, last);

    return;
  }

  const tag = await chosenTag(head, showAndSuggest(head, last));

  const notes = writeReleaseNotes(
    tag,
    last === undefined ? undefined : `${last}..${head}`
  );

  await confirmShip(tag);
  ensureMainUnmoved(head);
  pushTag(tag, head);
  await fireBuildHook(hook, tag);
  publishReleaseNotes(tag, notes);
};

try {
  await deploy();
} catch (error) {
  if (!(error instanceof StopError)) {
    throw error;
  }

  console.log(error.message);
  process.exitCode = 1;
} finally {
  input.close();
}
