/**
 * Every suppression the repo tolerates, per file and rule, checked by
 * `vpr tolerated`. Fix a finding before you list it; a new entry needs its
 * reason in the suppression and a reviewer's eye. Only a human raises `LIMIT`.
 */
export const LIMIT = 28;

export const TOLERATED = {
  "apps/server/src/modules/wishlists/lib/wish-queries.ts": {
    "fallow/code-duplication": 1,
  },
  "apps/web/src/modules/easter-egg/christmas/candy-cane.tsx": {
    "shadcn/no-raw-colors": 3,
  },
  "apps/web/src/modules/easter-egg/christmas/still-snow.tsx": {
    "no-magic-numbers": 1,
    "shadcn/no-raw-colors": 2,
  },
  "apps/web/src/modules/preferences/preferences-provider.tsx": {
    "react/hook-use-state": 1,
  },
  "apps/web/src/modules/pwa/install-prompt.ts": {
    "no-var": 1,
  },
  "packages/brand/src/logo.tsx": {
    "shadcn/no-raw-colors": 4,
  },
  "packages/effect-query/src/http-api-procedures.ts": {
    "anti-slop/no-reflect-get": 1,
    "anti-slop/no-runtime-typeof": 2,
    "anti-slop/no-unknown-parameters": 2,
    "effecttsgo/any-unknown-in-error-context": 1,
    "typescript/no-unsafe-type-assertion": 1,
  },
  "packages/effect-query/src/mutate-effect.ts": {
    "typescript/no-unsafe-type-assertion": 1,
  },
  "packages/effect-query/src/procedure.ts": {
    "typescript/no-unsafe-type-assertion": 2,
  },
  "packages/form/src/form-label.tsx": {
    "shadcn/require-static-classes": 1,
  },
  "packages/form/src/form-select-field.tsx": {
    "shadcn/require-static-classes": 1,
  },
  "packages/form/src/schema-form-options.ts": {
    "typescript/promise-function-async": 1,
  },
  "packages/i18n/src/resolve-message.ts": {
    "typescript/no-unsafe-type-assertion": 1,
  },
  "packages/ui-state/src/ui-state.ts": {
    "no-redeclare": 1,
  },
} as const satisfies Readonly<Record<string, Readonly<Record<string, number>>>>;
