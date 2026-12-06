import { RuleTester } from "vite-plus/lint/plugins-dev";
import { describe, it } from "vite-plus/test";

import { inferredServices as rule } from "#/rules/inferred-services.ts";

const ConfiguredRuleTester = Object.assign(RuleTester, { describe, it });

const filename = "/repo/apps/server/src/modules/notes/lib/service.ts";

new ConfiguredRuleTester().run("inferred-services", rule, {
  invalid: [
    {
      code: `class Notes extends Context.Service<Notes, { readonly list: () => Effect.Effect<void> }>()("Notes") {}`,
      errors: [
        {
          message:
            "Infer the service's type from its make: `Context.Service<X>()(id, { make })`, with the parameters typed inline.",
        },
      ],
      filename,
    },
  ],
  valid: [
    {
      code: `class Notes extends Context.Service<Notes>()("Notes", { make }) {}`,
      filename,
    },
    { code: `const a = Other.Service<A, B>();`, filename },
  ],
});
