// Not ultracite/oxlint/landmines: that preset loads the subpath plugins of
// landmines 0.1, which 0.4 only ships as one plugin.
import landmines from "@interfere/landmines/configs/recommended.json" with { type: "json" };
import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import { jsPluginSettings, selectJsPlugins } from "ultracite/oxlint/js-plugins";
import shadcn from "ultracite/oxlint/shadcn";
import vitest from "ultracite/oxlint/vitest";

const jsPlugins = selectJsPlugins(["react-doctor"]);

// The JSON import types each severity as string, which oxlint's rule map refuses.
const landminesRules = Object.fromEntries(
  Object.keys(landmines.rules).map((rule) => [rule, "error" as const])
);

const relativeImport = {
  group: ["./*", "../*"],
  message:
    "Use the #/ subpath import (package.json `imports`), not a relative path.",
};

export default defineConfig({
  env: core.env,
  extends: [core, vitest, jsPlugins, shadcn, antiSlop],
  ignorePatterns: core.ignorePatterns,
  jsPlugins: [
    ...jsPlugins.jsPlugins,
    ...shadcn.jsPlugins,
    ...landmines.jsPlugins,
    "@zenvie/oxlint-plugin",
  ],
  options: { typeAware: true, typeCheck: true },
  overrides: [
    {
      // Workspace code imports through its `#/` subpath import (package.json
      // `imports`) or another package's exports, never a relative path.
      files: ["apps/*/src/**", "packages/*/src/**"],
      rules: {
        "no-restricted-imports": ["error", { patterns: [relativeImport] }],
      },
    },
    {
      // A form's dialog shows why its submit failed above the footer, which
      // form.DialogFooter does (same rule, so it repeats the relative path).
      files: ["apps/web/src/**"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [
              {
                importNames: ["ResponsiveDialogFooter"],
                message:
                  "Use form.DialogFooter: it shows why a submit failed above the footer.",
                name: "@zenvie/ui/responsive-dialog",
              },
            ],
            patterns: [relativeImport],
          },
        ],
      },
    },
    {
      // packages/ui and packages/form come from ntatoud/quack-starter and keep its
      // style (function declarations, arbitrary sizes in the theme's components,
      // React Compiler memoization), so they stay in sync with it.
      files: ["packages/ui/**", "packages/form/**"],
      rules: {
        "eslint/func-style": "off",
        "react-doctor/context-provider-value-from-unmemoized-local-literal":
          "off",
        "react-doctor/rerender-lazy-ref-init": "off",
        "shadcn/no-arbitrary-values": "off",
        "unicorn/consistent-function-scoping": "off",
      },
    },
    {
      // A test sizes the box it renders into with the numbers it asserts on.
      files: ["packages/ui/src/**/*.test.tsx"],
      rules: {
        "shadcn/no-inline-styles": "off",
      },
    },
    {
      // A test reads best with the values it asserts on in plain sight: the
      // HTTP status it expects, the fixture's price, the box it renders into.
      files: ["**/*.test.ts", "**/*.test.tsx"],
      rules: { "no-magic-numbers": "off" },
    },
    {
      // TanStack infers a route's types in the order of its options, which
      // react-doctor's tanstack-start-route-property-order checks instead.
      files: ["apps/web/src/routes/**"],
      rules: { "sort-keys": "off" },
    },
    {
      // A server module of src/modules is used through its index.ts only.
      // A service's type comes from its make, not a copy written out above it.
      files: ["apps/server/src/**"],
      rules: {
        "zenvie/inferred-services": "error",
        "zenvie/module-boundaries": "error",
      },
    },
    {
      // A server test builds its app with testApp, and never copies a helper.
      files: ["apps/server/src/**/*.test.ts"],
      rules: {
        "zenvie/prefer-shared-helpers": [
          "error",
          {
            calls: [
              {
                pattern: String.raw`^HttpRouter\.toWebHandler\(`,
                use: "testApp",
              },
            ],
            helpers: "apps/server/src/modules/testing/index.ts",
          },
        ],
      },
    },
    {
      // A web test answers the API with stubApi, and never copies a helper.
      files: ["apps/web/src/**/*.test.ts", "apps/web/src/**/*.test.tsx"],
      rules: {
        "zenvie/prefer-shared-helpers": [
          "error",
          {
            calls: [
              { pattern: String.raw`^vi\.stubGlobal\("fetch"`, use: "stubApi" },
              {
                pattern: String.raw`^vi\.spyOn\(globalThis, "fetch"`,
                use: "stubApi",
              },
            ],
            helpers: "apps/web/src/lib/test-utils.tsx",
          },
        ],
      },
    },
    {
      // An endpoint declares its Permission and description with `documented`.
      files: ["packages/contracts/src/**"],
      rules: {
        "zenvie/prefer-shared-helpers": [
          "error",
          {
            calls: [
              {
                pattern: String.raw`\.annotate\(RequiredPermission`,
                use: "documented(permission, description)",
              },
            ],
          },
        ],
      },
    },
  ],
  rules: {
    ...landminesRules,
    // Ultracite turns it off; a named constant says what a number means and
    // where else it lives. -1, 0, 1 and 2 read as themselves.
    "no-magic-numbers": [
      "error",
      {
        ignore: [-1, 0, 1, 2],
        ignoreArrayIndexes: true,
        ignoreDefaultValues: true,
        ignoreEnums: true,
        ignoreNumericLiteralTypes: true,
        ignoreReadonlyClassProperties: true,
        ignoreTypeIndexes: true,
      },
    ],
    // Object keys go in alphabetical order, as the Review used to ask by hand.
    "sort-keys": "error",
    // A false positive on Effect's documented API: it fires on the class
    // factories `Schema.TaggedError<Self>()(...)` and `Data.taggedEnum`'s
    // constructors, which are calls, not throws (as mattpocock/cookout does).
    "unicorn/throw-new-error": "off",
    // A comment says why, in 4 lines or fewer, or isn't there.
    "zenvie/no-low-value-comments": "error",
  },
  settings: jsPluginSettings,
});
