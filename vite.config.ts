import type { OxlintConfig } from "oxlint";
import { defineConfig } from "vite-plus";

import { presets as serverPresets } from "./apps/server/oxlint.config.ts";
import { presets as webPresets } from "./apps/web/oxlint.config.ts";
import fmt from "./oxfmt.config.ts";
import lint from "./oxlint.config.ts";

const scopeTo = (dir: string, presets: OxlintConfig[]) =>
  presets.flatMap(({ jsPlugins, overrides = [], plugins, rules }) => [
    { files: [`${dir}/**`], jsPlugins, plugins, rules },
    ...overrides.map((override) => ({
      ...override,
      files: override.files.map((pattern) => `${dir}/${pattern}`),
    })),
  ]);

export default defineConfig({
  fmt,
  lint: {
    ...lint,
    overrides: [
      ...(lint.overrides ?? []),
      ...scopeTo("apps/web", webPresets),
      ...scopeTo("apps/server", serverPresets),
      ...scopeTo("packages/effect-kysely", serverPresets),
      ...scopeTo("packages/contracts", serverPresets),
      ...scopeTo("packages/effect-query", serverPresets),
      ...scopeTo("packages/ui-state", serverPresets),
      ...scopeTo("packages/oxlint-plugin", serverPresets),
    ],
  },
  run: {
    cache: true,
  },
  test: { projects: ["apps/*", "packages/*"] },
});
