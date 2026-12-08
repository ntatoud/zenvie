import { RuleTester } from "vite-plus/lint/plugins-dev";

import { preferSharedHelpers as rule } from "#/rules/prefer-shared-helpers.ts";

const helpers = "src/rules/prefer-shared-helpers.ts";
const filename = `${import.meta.dirname.replaceAll("\\", "/")}/notes.test.ts`;

const options = [
  {
    calls: [
      { pattern: String.raw`^HttpRouter\.toWebHandler\(`, use: "testApp" },
      { pattern: String.raw`^vi\.stubGlobal\("fetch"`, use: "stubApi" },
    ],
    helpers: [helpers],
  },
];

const boundaries = "src/rules/module-boundaries.ts";

const severalHelpers = [{ helpers: [helpers, boundaries] }];

const fails = (code: string, message: string) => ({
  code,
  errors: [{ message }],
  filename,
  options,
});

const passes = (code: string) => ({ code, filename, options });

new RuleTester().run("prefer-shared-helpers", rule, {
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
    {
      code: "const moduleBoundaries = () => 1;",
      errors: [
        {
          message: `\`moduleBoundaries\` is a shared helper of ${boundaries}: import it instead of declaring your own.`,
        },
      ],
      filename,
      options: severalHelpers,
    },
  ],
  valid: [
    passes(`vi.stubGlobal("navigator", stub);`),
    passes("const handler = testApp();"),
    passes(
      "const f = () => { const preferSharedHelpers = 1; return preferSharedHelpers; };"
    ),
    {
      code: "export const preferSharedHelpers = 1;",
      filename: `${import.meta.dirname.replaceAll("\\", "/")}/prefer-shared-helpers.ts`,
      options,
    },
    {
      code: "export const moduleBoundaries = 1;",
      filename: `${import.meta.dirname.replaceAll("\\", "/")}/module-boundaries.ts`,
      options: severalHelpers,
    },
  ],
});
