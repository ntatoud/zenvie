import { strict } from "@effect/tsgo/oxlint-presets";
import { defineConfig } from "oxlint";

import root from "../../oxlint.config.ts";

export const presets = [strict];

export default defineConfig({
  env: root.env,
  extends: [root, ...presets],
  ignorePatterns: root.ignorePatterns,
  settings: root.settings,
});
