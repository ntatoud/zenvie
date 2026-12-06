const releaseTag = /^v(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)$/u;

const SHORT_SHA_LENGTH = 7;

type Release = readonly [number, number, number];

const parseRelease = (tag: string): Release[] => {
  const groups = releaseTag.exec(tag)?.groups;

  return groups === undefined
    ? []
    : [[Number(groups.major), Number(groups.minor), Number(groups.patch)]];
};

const compareReleases = (a: Release, b: Release) =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** The highest `vX.Y.Z` of the tags, without its `v`; `0.0.0` with none. */
const lastRelease = (tags: readonly string[]) => {
  let highest: Release = [0, 0, 0];

  for (const release of tags.flatMap(parseRelease)) {
    if (compareReleases(release, highest) > 0) {
      highest = release;
    }
  }

  return highest.join(".");
};

/**
 * A display string nothing sorts, hence `-` over semver's `+`. `context` is
 * Netlify's CONTEXT, undefined locally. The highest of `tags` stands for the
 * last release: `git describe` needs history a shallow clone lacks.
 */
export const deployVersion = ({
  context,
  reviewId,
  sha,
  tags,
}: {
  readonly context?: string;
  readonly reviewId?: string;
  readonly sha: string;
  readonly tags: readonly string[];
}) => {
  const release = lastRelease(tags);
  const shortSha = sha.slice(0, SHORT_SHA_LENGTH);

  switch (context) {
    case "production": {
      return release;
    }

    case "deploy-preview": {
      if (reviewId !== undefined && reviewId !== "") {
        return `${release}-pr.${reviewId}.${shortSha}`;
      }

      return `${release}-branch.${shortSha}`;
    }

    case undefined: {
      return `${release}-local.${shortSha}`;
    }

    default: {
      return `${release}-branch.${shortSha}`;
    }
  }
};
