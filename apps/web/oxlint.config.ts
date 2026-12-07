import { defineConfig } from "oxlint";
import react from "ultracite/oxlint/react";
import tanstack from "ultracite/oxlint/tanstack";
import tanstackJsPlugins from "ultracite/oxlint/tanstack/js-plugins";

import root from "../../oxlint.config.ts";

export const presets = [react, tanstack, tanstackJsPlugins];

export default defineConfig({
  env: root.env,
  extends: [root, ...presets],
  ignorePatterns: root.ignorePatterns,
  settings: root.settings,
});
