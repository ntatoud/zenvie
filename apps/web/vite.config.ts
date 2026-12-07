import { existsSync } from "node:fs";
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
import { playwright } from "vite-plus/test/browser-playwright";

import lint from "./oxlint.config.ts";
import { versionDefines } from "./src/modules/version/version-defines.ts";

// Under portless (`vpr dev`), the browser reaches the app on PORTLESS_URL, not
// on localhost:3000. Auth checks the Origin of its requests against APP_URL, so
// it takes that URL, before .env could set another.
if (process.env.PORTLESS_URL !== undefined) {
  process.env.APP_URL = process.env.PORTLESS_URL;
}

// The server reads its config (DATABASE_URL, ...) from process.env, which Vite
// does not fill from .env files. Variables already set win.
const rootEnv = new URL("../../.env", import.meta.url);

if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

// Vite loads the API handler on the first request. Load it when the dev server
// starts instead, so the server's own checks (its env) stop it at once. Not
// under Vitest: its server inlines the handler's dependencies, and `ws`, a
// CommonJS one, then fails to load.
const loadApiOnStart = (): Plugin => ({
  configureServer: async (server) => {
    if (process.env.VITEST !== undefined) {
      return;
    }

    await server.ssrLoadModule("@zenvie/server/handler");
  },
  name: "zenvie:load-api-on-start",
});

// Under portless, portless prints the app's own port (http://127.0.0.1:<port>)
// beside its URL, but auth refuses that origin and its cookies are Secure, so
// a page there reaches no API. Send it to the portless URL instead. portless
// keeps the browser's Host, so only a direct request carries another.
const TEMPORARY_REDIRECT = 307;

const redirectToPortless = (): Plugin => ({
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
});

// Netlify's function sees neither DEPLOY_PRIME_URL nor CONTEXT at runtime, so
// the build bakes them in: the server needs its own origin, and the context to
// offer Dev sign-in in a Deploy Preview. Production takes the site's main URL.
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

  // The Neon branch the Deploy Preview build made (docs/adr/0007). Only the
  // server reads it.
  const previewDatabaseUrl = process.env.PREVIEW_DATABASE_URL;

  if (process.env.CONTEXT === "deploy-preview") {
    if (previewDatabaseUrl === undefined) {
      throw new Error("A Deploy Preview build needs PREVIEW_DATABASE_URL");
    }

    netlifyDefines["globalThis.__NETLIFY_PREVIEW_DATABASE_URL__"] =
      JSON.stringify(previewDatabaseUrl);
  }
}

export default defineConfig({
  // The version the account page shows, and the commit it links to.
  define: { ...netlifyDefines, ...versionDefines({ onNetlify }) },
  // Serves the client bundled, as a build would: about 60 files instead of 650
  // (Paraglide's per-message modules, the effect and simple-icons barrels).
  // Experimental: `vp dev` without it is the fallback. Not under Vitest, whose
  // browser tests serve their own modules.
  experimental: { bundledDev: process.env.VITEST === undefined },
  lint,
  plugins: [
    // Console piping echoes a server error to the browser and back without
    // end, e.g. the "aborted" a cancelled /api request logs.
    devtools({ consolePiping: { enabled: false } }),
    tailwindcss(),
    // Recompiles the catalog of @zenvie/i18n when a message changes; `vp install` compiles it the same way.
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
      // A test beside the routes is no route.
      router: { routeFileIgnorePattern: String.raw`\.test\.tsx?$` },
    }),
    viteReact({ compiler: true }),
    // Only there: in `vp dev` its Netlify emulation would serve requests and
    // set variables of its own.
    onNetlify ? netlify() : null,
  ],
  resolve: { tsconfigPaths: true },
  // Without portless (`vp dev apps/web`), the port APP_URL of .env.example
  // expects. portless passes its own with --port, which wins.
  // Not under Vitest: its browser server inherits strictPort, and would fail
  // instead of moving on when the tests of another package hold its port.
  server: { port: 3000, strictPort: process.env.VITEST === undefined },
  test: {
    projects: [
      // Plain modules run in Node.
      {
        extends: true,
        test: {
          // The route tree imports the API's handler, which checks the
          // server's env as it loads; a test never opens the database.
          env: {
            APP_URL: "http://localhost:3000",
            DATABASE_URL: "postgres://zenvie:zenvie@127.0.0.1:54321/zenvie",
          },
          include: ["src/**/*.test.ts"],
          name: "node",
        },
      },
      // Components run in a browser, compiled as the app compiles them, without
      // TanStack Start: a test mounts its own router.
      {
        plugins: [
          tailwindcss(),
          viteReact({ compiler: true }),
          // Serves the worker the tests answer the API with.
          msw({ mode: "worker-only" }),
        ],
        test: {
          browser: {
            enabled: true,
            headless: true,
            instances: [{ browser: "chromium" }],
            provider: playwright(),
          },
          include: ["src/**/*.test.tsx"],
          name: "browser",
          setupFiles: ["src/styles.css", "src/lib/test-setup.ts"],
        },
      },
    ],
  },
});
