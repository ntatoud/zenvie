import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import type { Plugin } from "vite-plus";

import { PICTURE_CACHE, PICTURE_CACHE_OPENED } from "#/lib/picture-cache.ts";

const SOURCE = new URL("service-worker/sw.js", import.meta.url);

const VERSION_LENGTH = 12;

/**
 * `source` (`sw.js`) with what it needs from the build: the files to
 * precache, and a version that changes with them, which a deploy's new worker
 * uses to replace the last one's cache.
 */
export const serviceWorkerSource = (
  source: string,
  files: readonly string[]
) => {
  const precache = files.flatMap((file) =>
    file.startsWith("assets/") ? [`/${file}`] : []
  );

  const version = createHash("sha256")
    .update([source, ...precache].join("\n"))
    .digest("hex")
    .slice(0, VERSION_LENGTH);

  return source
    .replace('"__VERSION__"', JSON.stringify(version))
    .replace('["__PRECACHE__"]', JSON.stringify(precache))
    .replace('"__PICTURE_CACHE__"', JSON.stringify(PICTURE_CACHE))
    .replace(
      '"__PICTURE_CACHE_OPENED__"',
      JSON.stringify(PICTURE_CACHE_OPENED)
    );
};

/** Writes `/sw.js` beside the client build (ADR 0023). */
export const serviceWorker = () =>
  ({
    apply: "build",
    applyToEnvironment: ({ name }) => name === "client",
    async generateBundle(_options, bundle) {
      const source = await readFile(SOURCE, "utf-8");

      this.emitFile({
        fileName: "sw.js",
        source: serviceWorkerSource(source, Object.keys(bundle)),
        type: "asset",
      });
    },
    name: "zenvie:service-worker",
  }) satisfies Plugin;
