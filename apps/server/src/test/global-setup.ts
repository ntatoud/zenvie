import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { PgliteClient } from "@effect/sql-pglite";
import { Effect } from "effect";
import type { TestProject } from "vite-plus/test/node";

import { seedDevUsers } from "#/modules/auth/index.ts";
import { migrate, nameTransforms } from "#/modules/database/index.ts";
import type { Templates } from "#/test/templates.ts";

const dumpTemplates = Effect.fnUntraced(
  function* templates(directory: string) {
    const client = yield* PgliteClient.PgliteClient;

    const save = Effect.fnUntraced(function* save(name: string) {
      const data = yield* client.dumpDataDir("none");
      const file = path.join(directory, `${name}.tar`);

      yield* Effect.promise(async () => {
        await writeFile(file, new Uint8Array(await data.arrayBuffer()));
      });

      return file;
    });

    const empty = yield* save("empty");

    yield* migrate;
    const migrated = yield* save("migrated");

    yield* seedDevUsers;
    const seeded = yield* save("seeded");

    return { empty, migrated, seeded } satisfies Templates;
  },
  Effect.provide(PgliteClient.layer(nameTransforms)),
  Effect.orDie
);

export default async function setup(project: TestProject) {
  const directory = await mkdtemp(path.join(tmpdir(), "zenvie-server-test-"));

  project.provide(
    "databaseTemplates",
    await Effect.runPromise(dumpTemplates(directory))
  );

  return async () => {
    await rm(directory, { force: true, recursive: true });
  };
}
