import { RuleTester } from "vite-plus/lint/plugins-dev";
import { describe, it } from "vite-plus/test";

import { preferSharedHelpers as rule } from "#/rules/prefer-shared-helpers.ts";

const ConfiguredRuleTester = Object.assign(RuleTester, { describe, it });

// This rule's own file stands in for a helper module: it exports `preferSharedHelpers`.
const helpers = "src/rules/prefer-shared-helpers.ts";
const filename = `${import.meta.dirname.replaceAll("\\", "/")}/notes.test.ts`;

const options = [
  {
    calls: [
      { pattern: String.raw`^HttpRouter\.toWebHandler\(`, use: "testApp" },
      { pattern: String.raw`^vi\.stubGlobal\("fetch"`, use: "stubApi" },
    ],
    helpers,
  },
];

const fails = (code: string, message: string) => ({
  code,
  errors: [{ message }],
  filename,
  options,
});

const passes = (code: string) => ({ code, filename, options });

new ConfiguredRuleTester().run("prefer-shared-helpers", rule, {
  invalid: [
    fails(
      "const h = HttpRouter.toWebHandler(AppLayer);",
      "Use testApp, the shared helper, instead of `HttpRouter.toWebHandler`."
    ),
    fails(
      `vi.stubGlobal("fetch", stub);`,
      "Use stubApi, the shared helper, instead of `vi.stubGlobal`."
    ),
    fails(
      "const preferSharedHelpers = () => 1;",
      `\`preferSharedHelpers\` is a shared helper of ${helpers}: import it instead of declaring your own.`
    ),
    fails(
      "export function preferSharedHelpers() {}",
      `\`preferSharedHelpers\` is a shared helper of ${helpers}: import it instead of declaring your own.`
    ),
  ],
  valid: [
    passes(`vi.stubGlobal("navigator", stub);`),
    passes("const handler = testApp();"),
    // Inside a function, the name is a local, not a copy of the helper.
    passes(
      "const f = () => { const preferSharedHelpers = 1; return preferSharedHelpers; };"
    ),
    {
      code: "export const preferSharedHelpers = 1;",
      filename: `${import.meta.dirname.replaceAll("\\", "/")}/prefer-shared-helpers.ts`,
      options,
    },
  ],
});
