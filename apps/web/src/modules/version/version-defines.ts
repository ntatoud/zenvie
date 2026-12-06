import { execFileSync } from "node:child_process";

import { deployVersion } from "#/modules/version/deploy-version.ts";

const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf-8", stdio: "pipe" }).trim();

// Netlify may build from a clone cached before the tag was pushed: fetch them first. Without git, no tags.
const listReleaseTags = (...args: string[]) => {
  try {
    return git("tag", "--list", "v*", ...args)
      .split("\n")
      .filter(Boolean);
  } catch {
    return [];
  }
};

const releaseTags = ({ onNetlify }: { readonly onNetlify: boolean }) => {
  if (onNetlify) {
    try {
      git("fetch", "--tags", "--force", "--quiet", "origin");
    } catch (error) {
      console.warn(
        "Could not fetch the release tags, using the clone's",
        error
      );
    }
  }

  // Only the tags the commit contains, or all of them when a shallow clone reaches none.
  const reachable = listReleaseTags("--merged", "HEAD");

  return reachable.length > 0 ? reachable : listReleaseTags();
};

const commitSha = () => {
  try {
    return process.env.COMMIT_REF ?? git("rev-parse", "HEAD");
  } catch {
    return "";
  }
};

/** The Vite `define`s baking the version and commit into the bundle (`AppVersion`). Build-time only. */
export const versionDefines = ({
  onNetlify,
}: {
  readonly onNetlify: boolean;
}) => {
  const sha = commitSha();

  return {
    "globalThis.__APP_COMMIT__": JSON.stringify(sha),
    "globalThis.__APP_VERSION__": JSON.stringify(
      deployVersion({
        context: onNetlify ? process.env.CONTEXT : undefined,
        reviewId: process.env.REVIEW_ID,
        sha,
        tags: releaseTags({ onNetlify }),
      })
    ),
  };
};
