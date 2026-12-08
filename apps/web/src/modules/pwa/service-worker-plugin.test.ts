import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vite-plus/test";

import { PICTURE_CACHE, PICTURE_CACHE_OPENED } from "#/lib/picture-cache.ts";
import { serviceWorkerSource } from "#/modules/pwa/service-worker-plugin.ts";

const source = await readFile(
  new URL("service-worker/sw.js", import.meta.url),
  "utf-8"
);

const BUILD = ["assets/index-a1.js", "assets/index-b2.css", "sw.js"];

const versionOf = (worker: string) =>
  /const VERSION = "(?<version>[0-9a-f]+)";/u.exec(worker)?.groups?.version;

describe(serviceWorkerSource, () => {
  it("precaches the build's assets", () => {
    expect(serviceWorkerSource(source, BUILD)).toContain(
      'const PRECACHE = ["/assets/index-a1.js","/assets/index-b2.css"];'
    );
  });

  it("names the cache the page erases pictures from", () => {
    expect(serviceWorkerSource(source, BUILD)).toContain(
      `const PICTURE_CACHE = "${PICTURE_CACHE}";`
    );
    expect(serviceWorkerSource(source, BUILD)).toContain(
      `const PICTURE_CACHE_OPENED = "${PICTURE_CACHE_OPENED}";`
    );
  });

  it("leaves no placeholder for the build to fill", () => {
    expect(serviceWorkerSource(source, BUILD)).not.toMatch(/__[A-Z_]+__/u);
  });

  it("changes its version with a deploy's assets, so it replaces their cache", () => {
    const deployed = serviceWorkerSource(source, BUILD);
    const next = serviceWorkerSource(source, ["assets/index-c3.js"]);

    expect(versionOf(deployed)).toBeDefined();
    expect(versionOf(next)).not.toBe(versionOf(deployed));
  });
});
