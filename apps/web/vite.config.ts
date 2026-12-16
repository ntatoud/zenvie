import { existsSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

import { paraglideVitePlugin } from "@inlang/paraglide-js";
import netlify from "@netlify/vite-plugin-tanstack-start";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { msw } from "msw/vite";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite-plus";

import { testBrowser } from "@zenvie/ui/testing/browser";

import lint from "./oxlint.config.ts";
import { pictureSweepFunction } from "./src/modules/picture-sweep/netlify-function.ts";
import { serviceWorker } from "./src/modules/pwa/service-worker-plugin.ts";
import { versionDefines } from "./src/modules/version/version-defines.ts";

if (process.env.PORTLESS_URL !== undefined) {
  process.env.APP_URL = process.env.PORTLESS_URL;
}

const rootEnv = new URL("../../.env", import.meta.url);

if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const loadApiOnStart = () =>
  ({
    configureServer: async (server) => {
      // WARNING: under Vitest the server inlines the handler's dependencies and the CommonJS `ws` then fails to load.
      if (process.env.VITEST !== undefined) {
        return;
      }

      await server.ssrLoadModule("@zenvie/server/handler");
    },
    name: "zenvie:load-api-on-start",
  }) satisfies Plugin;

const TEMPORARY_REDIRECT = 307;

const redirectToPortless = () =>
  ({
    configureServer: (server) => {
      const portlessUrl = process.env.PORTLESS_URL;

      if (portlessUrl === undefined) {
        return;
      }

      const portless = new URL(portlessUrl);

      server.middlewares.use((req, res, next) => {
        if (req.headers.host === portless.host) {
          next();

          return;
        }

        res.writeHead(TEMPORARY_REDIRECT, {
          location: new URL(req.url ?? "/", portless).href,
        });
        res.end();
      });
    },
    name: "zenvie:redirect-to-portless",
  }) satisfies Plugin;

const onNetlify = process.env.NETLIFY === "true";

const netlifyDeployUrl =
  process.env.CONTEXT === "production"
    ? process.env.URL
    : process.env.DEPLOY_PRIME_URL;

const netlifyDefines: Record<string, string> = {};

if (onNetlify) {
  netlifyDefines["globalThis.__NETLIFY_CONTEXT__"] = JSON.stringify(
    process.env.CONTEXT
  );

  if (netlifyDeployUrl !== undefined) {
    netlifyDefines["globalThis.__NETLIFY_DEPLOY_URL__"] =
      JSON.stringify(netlifyDeployUrl);
  }

  const previewDatabaseUrl = process.env.PREVIEW_DATABASE_URL;

  if (process.env.CONTEXT === "deploy-preview") {
    if (previewDatabaseUrl === undefined) {
      throw new Error("A Deploy Preview build needs PREVIEW_DATABASE_URL");
    }

    netlifyDefines["globalThis.__NETLIFY_PREVIEW_DATABASE_URL__"] =
      JSON.stringify(previewDatabaseUrl);
  }
}

const MAX_TEST_WORKERS = 4;

export default defineConfig({
  define: { ...netlifyDefines, ...versionDefines({ onNetlify }) },
  experimental: { bundledDev: process.env.VITEST === undefined },
  lint,
  plugins: [
    // WARNING: console piping echoes a server error to the browser and back without end.
    devtools({ consolePiping: { enabled: false } }),
    tailwindcss(),
    paraglideVitePlugin({
      outdir: fileURLToPath(
        new URL("../../packages/i18n/src/paraglide", import.meta.url)
      ),
      project: fileURLToPath(
        new URL("../../packages/i18n/project.inlang", import.meta.url)
      ),
    }),
    loadApiOnStart(),
    redirectToPortless(),
    tanstackStart({
      router: { routeFileIgnorePattern: String.raw`\.test\.tsx?$` },
    }),
    viteReact({ compiler: true }),
    serviceWorker(),
    onNetlify ? netlify() : null,
    onNetlify ? pictureSweepFunction() : null,
  ],
  resolve: { tsconfigPaths: true },
  server: { port: 3000, strictPort: process.env.VITEST === undefined },
  // WARNING: bundled, sharp looks for its native binary next to the bundle and fails to load.
  ssr: { external: ["sharp"] },
  test: {
    maxWorkers: Math.max(
      1,
      Math.min(MAX_TEST_WORKERS, availableParallelism() - 1)
    ),
    projects: [
      {
        extends: true,
        test: {
          env: {
            APP_URL: "http://localhost:3000",
            DATABASE_URL: "postgres://zenvie:zenvie@127.0.0.1:54321/zenvie",
          },
          include: ["src/**/*.test.ts"],
          name: "node",
        },
      },
      {
        extends: true,
        plugins: [msw({ mode: "worker-only" })],
        test: {
          browser: testBrowser,
          include: ["src/**/*.test.tsx"],
          name: "browser",
          setupFiles: ["src/styles.css", "src/lib/test-setup.ts"],
        },
      },
    ],
  },
});
