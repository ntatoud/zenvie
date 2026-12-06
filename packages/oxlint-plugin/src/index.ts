import { definePlugin } from "vite-plus/lint/plugins";

import { inferredServices } from "#/rules/inferred-services.ts";
import { moduleBoundaries } from "#/rules/module-boundaries.ts";
import { noLowValueComments } from "#/rules/no-low-value-comments.ts";
import { preferSharedHelpers } from "#/rules/prefer-shared-helpers.ts";

export default definePlugin({
  meta: { name: "zenvie" },
  rules: {
    "inferred-services": inferredServices,
    "module-boundaries": moduleBoundaries,
    "no-low-value-comments": noLowValueComments,
    "prefer-shared-helpers": preferSharedHelpers,
  },
});
