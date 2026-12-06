import { definePlugin } from "vite-plus/lint/plugins";

import { moduleBoundaries } from "#/rules/module-boundaries.ts";
import { noLowValueComments } from "#/rules/no-low-value-comments.ts";

export default definePlugin({
  meta: { name: "zenvie" },
  rules: {
    "module-boundaries": moduleBoundaries,
    "no-low-value-comments": noLowValueComments,
  },
});
