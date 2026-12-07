import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";

const SITE = "02d82794-398e-4747-ab50-f01513d2b217";

const HOOK = "manual-prod";

const FIRST = "0.1.0";

const VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u;

const FEAT = /^feat(?:\([^)]*\))?!?:/u;

const COMMIT_LINE = "--format=%h %s";

const DEPLOYS = "https://app.netlify.com/projects/zenvie/deploys";

const AGENT_ENV = ["CLAUDECODE", "CODEX_SANDBOX", "CODEX_THREAD_ID"];

const INTERRUPTED = 130;

const REPO = "ntatoud/zenvie";

const USER_FACING =
  /^(?:feat|fix)(?:\([^)]*\))?!?:\s*(?<subject>.+?)(?:\s*\(#\d+\))*$/u;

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

const userFacingCommits = (range: string) =>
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

const claudeDraft = (commits: readonly Commit[], head: string) => {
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

const subjectsDraft = (commits: readonly Commit[]) => {
  const section = (heading: string, type: string) => {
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

const draft = (range: string | undefined) => {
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

const edit = (file: string) => {
  const editor = execFileSync("git", ["var", "GIT_EDITOR"], {
    encoding: "utf-8",
  }).trim();

  spawnSync("sh", ["-c", `${editor} "$1"`, editor, file], {
    stdio: "inherit",
  });
};

const writeReleaseNotes = (tag: string, range: string | undefined) => {
  const file = path.join(tmpdir(), `zenvie-${tag}-notes.md`);
  writeFileSync(file, `${draft(range)}\n`);
  console.log(
    `Release notes of ${tag}, for the people who use Zenvie: edit them, save, close the editor. Empty them to publish none.`
  );
  edit(file);
  const notes = readFileSync(file, "utf-8").trim();

  if (notes === "") {
    console.log("No release notes: none will be published.");
  } else {
    console.log(`\n${notes}\n`);
  }

  return notes === "" ? undefined : file;
};

const hasRelease = (tag: string) =>
  spawnSync("gh", ["release", "view", tag, "--repo", REPO], {
    stdio: "ignore",
  }).status === 0;

const publishReleaseNotes = (tag: string, file: string | undefined) => {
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

class StopError extends Error {
  override readonly name = "StopError";
}

const run = (command: string, args: readonly string[]) =>
  execFileSync(command, args, {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const git = (...args: readonly string[]) => run("git", args);

const gitOrUndefined = (...args: readonly string[]) => {
  const result = spawnSync("git", args, {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "ignore"],
  });

  return result.status === 0 ? result.stdout.trim() : undefined;
};

const gitSucceeds = (...args: readonly string[]) =>
  gitOrUndefined(...args) !== undefined;

const input = createInterface({ input: process.stdin });

const lines = input[Symbol.asyncIterator]();

const ask = async (prompt: string) => {
  process.stdout.write(prompt);
  const line = await lines.next();

  if (line.done === true) {
    throw new StopError("No answer on stdin.");
  }

  return line.value.trim();
};

const ensureHuman = () => {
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

const confirmShip = async (tag: string) => {
  const typed = await ask(`Type ${tag} to ship it to production: `);

  if (typed !== tag) {
    throw new StopError("Cancelled: nothing tagged, nothing shipped.");
  }
};

interface BuildHook {
  readonly title: string;
  readonly url: string;
}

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

const ensureGh = () => {
  if (spawnSync("gh", ["auth", "status"], { stdio: "ignore" }).status !== 0) {
    throw new StopError(
      "The gh CLI publishes the release notes: install it and run gh auth login."
    );
  }
};

const hookUrl = () => {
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

const lastTag = (head: string) =>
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

const bump = (last: string, subjects: readonly string[]) => {
  const [major = 0, minor = 0, patch = 0] = last
    .slice(1)
    .split(".")
    .map(Number);

  return subjects.some((subject) => FEAT.test(subject))
    ? `${major}.${minor + 1}.0`
    : `${major}.${minor}.${patch + 1}`;
};

const ensureMainUnmoved = (head: string) => {
  const [tip] = git("ls-remote", "origin", "refs/heads/main").split("\t");

  if (tip !== head) {
    throw new StopError("origin/main moved while you answered: run it again.");
  }
};

const fireBuildHook = async (hook: string, tag: string) => {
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

const releaseRange = (tag: string) => {
  const previous = lastTag(`${tag}^`);

  return previous === undefined ? undefined : `${previous}..${tag}`;
};

const missingNotes = (tag: string) =>
  hasRelease(tag) ? undefined : writeReleaseNotes(tag, releaseRange(tag));

const rebuild = async (hook: string, head: string, last: string) => {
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

const showAndSuggest = (head: string, last: string | undefined) => {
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

const chosenTag = async (head: string, suggested: string) => {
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

const pushTag = (tag: string, head: string) => {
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

const deploy = async () => {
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
