import { RuleTester } from "vite-plus/lint/plugins-dev";

import { moduleBoundaries as rule } from "#/rules/module-boundaries.ts";

const src = "/repo/apps/server/src";
const notesIndex = `${src}/modules/notes/index.ts`;
const notesLib = `${src}/modules/notes/lib/service.ts`;
const notesTest = `${src}/modules/notes/index.test.ts`;
const testingModule = `${src}/modules/testing/index.ts`;
const otherModule = `${src}/modules/todos/lib/service.ts`;
const app = `${src}/app.ts`;

const throughIndex = (module: string) => ({
  message: `Import another module through its index.ts (#/modules/${module}/index.ts), not its internals.`,
});

new RuleTester().run("module-boundaries", rule, {
  invalid: [
    ...[otherModule, app, notesTest].map((filename) => ({
      code: `import { Users } from "#/modules/users/lib/service.ts";`,
      errors: [throughIndex("users")],
      filename,
    })),
    {
      code: `export { Notes } from "#/modules/notes/lib/service.ts";`,
      errors: [throughIndex("notes")],
      filename: otherModule,
    },
    {
      code: `export * from "#/modules/notes/lib/service.ts";`,
      errors: [throughIndex("notes")],
      filename: otherModule,
    },
    {
      code: `export const load = () => import("../../notes/lib/service.ts");`,
      errors: [throughIndex("notes")],
      filename: otherModule,
    },
    {
      code: `import { NotesSeed } from "#/modules/notes/seed.ts";`,
      errors: [throughIndex("notes")],
      filename: testingModule,
    },
    {
      code: `import { Notes } from "#/modules/notes/lib/service.ts";`,
      errors: [throughIndex("notes")],
      filename: testingModule,
    },
    {
      code: `import { aUser } from "#/modules/testing/lib/users.ts";`,
      errors: [throughIndex("testing")],
      filename: notesTest,
    },
  ],
  valid: [
    {
      code: `import { Notes } from "#/modules/notes/lib/service.ts";`,
      filename: notesIndex,
    },
    {
      code: `import { Notes } from "#/modules/notes/lib/service.ts";`,
      filename: notesTest,
    },
    { code: `import { Note } from "./note.ts";`, filename: notesLib },
    { code: `import * as Fs from "node:fs";`, filename: notesLib },
    {
      code: `import { Api } from "@zenvie/contracts/api";`,
      filename: notesLib,
    },
    {
      code: `import { db } from "#/modules/database/index.ts";`,
      filename: notesLib,
    },
    ...[otherModule, app, testingModule, notesTest].map((filename) => ({
      code: `import { NotesModule } from "#/modules/notes/index.ts";`,
      filename,
    })),
    {
      code: `export const load = () => import("#/modules/notes/index.ts");`,
      filename: otherModule,
    },
  ],
});
