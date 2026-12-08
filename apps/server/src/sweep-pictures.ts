import { Effect } from "effect";

import { Database } from "#/modules/database/index.ts";
import { sweepPicturesIn } from "#/modules/picture-sweep/index.ts";

export const sweepPictures = async (netlifyContext: string) => {
  await Effect.runPromise(
    sweepPicturesIn(netlifyContext).pipe(Effect.provide(Database))
  );
};
