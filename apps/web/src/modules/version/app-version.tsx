declare global {
  /** Baked in by the build (`deployVersion`, vite.config.ts); undefined under Vitest. */
  var __APP_VERSION__: string | undefined;
  /** The commit's full SHA; empty without git. */
  var __APP_COMMIT__: string | undefined;
}

const REPO_URL = "https://github.com/ntatoud/zenvie";

const release = /^\d+\.\d+\.\d+$/u;

/** A release links to its GitHub Release page, any other build to its commit. */
const versionUrl = (version: string, commit: string | undefined) => {
  if (release.test(version)) {
    return `${REPO_URL}/releases/tag/v${version}`;
  }

  return commit === undefined || commit === ""
    ? undefined
    : `${REPO_URL}/commit/${commit}`;
};

const className = "text-muted-foreground self-center text-xs";

/** The deploy's version, linking to its release or commit. */
export const AppVersion = () => {
  const version = globalThis.__APP_VERSION__;

  if (version === undefined) {
    return null;
  }

  const href = versionUrl(version, globalThis.__APP_COMMIT__);

  if (href === undefined) {
    return <p className={className}>{version}</p>;
  }

  return (
    <a
      className={`${className} underline-offset-4 hover:underline`}
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      {version}
    </a>
  );
};
