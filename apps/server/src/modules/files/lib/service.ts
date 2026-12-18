import { Context, Effect, Layer, Option } from "effect";

import { R2, R2Env } from "#/env.ts";
import type { StoredFile } from "#/modules/files/lib/file.ts";
import { placeholderUrlOf } from "#/modules/files/lib/placeholder.ts";
import { makeR2Store } from "#/modules/files/lib/r2.ts";

/**
 * Outside production, where no key may write the bucket (ADR 0017): stores
 * nothing, and points every URL at a picture the app serves.
 */
export const placeholderStore = {
  copy: (from: string, to: string) =>
    Effect.logDebug("File not copied", { from, to }),
  put: (key: string, file: StoredFile) =>
    Effect.logDebug("File not stored", { contentType: file.contentType, key }),
  remove: (key: string) => Effect.logDebug("File not deleted", { key }),
  urlOf: placeholderUrlOf,
};

const makeFileStore = Effect.gen(function* makeFileStore() {
  return Option.match(yield* R2, {
    onNone: () => placeholderStore,
    onSome: makeR2Store,
  });
});

/**
 * Where pictures' bytes live, by key (ADR 0017): R2 in production, a
 * placeholder elsewhere. A caller deletes an object only after the transaction
 * that dropped its last reference commits, and logs a failed delete: the
 * weekly sweep catches it.
 */
export class FileStore extends Context.Service<FileStore>()(
  "@zenvie/server/files/FileStore",
  {
    make: makeFileStore,
  }
) {
  static readonly layer = Layer.effect(FileStore, makeFileStore);

  /** R2 wherever it runs, for a script a human runs against production. */
  static readonly r2 = Layer.effect(
    FileStore,
    Effect.gen(function* makeR2FileStore() {
      return makeR2Store(yield* R2Env);
    })
  );
}

/** The placeholder, for what never reads a URL back: the seed. */
export const PlaceholderFiles = Layer.succeed(FileStore, placeholderStore);
