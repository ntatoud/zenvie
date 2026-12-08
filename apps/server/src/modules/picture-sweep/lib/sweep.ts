import { Clock, Duration, Effect, Option } from "effect";

import { r2In } from "#/env.ts";
import { makeR2Listing, makeR2Store } from "#/modules/files/index.ts";
import type { ListedFile } from "#/modules/files/index.ts";
import { referencedKeys } from "#/modules/picture-sweep/lib/referenced.ts";

const PICTURE_PREFIXES = ["profile/", "wish/"] as const;

const YOUNGEST_SWEPT = Duration.days(1);

const DELETES_AT_ONCE = 4;

const isOrphan =
  (referenced: ReadonlySet<string>, now: number) => (file: ListedFile) =>
    now - file.lastModified.getTime() > Duration.toMillis(YOUNGEST_SWEPT) &&
    !referenced.has(file.key);

/**
 * Deletes the pictures no row references, older than a day so a row still
 * committing keeps its own, in production alone (ADR 0017): elsewhere it does
 * nothing. A failed delete waits for next week. The number of keys deleted.
 */
export const sweepPicturesIn = Effect.fn("PictureSweep")(
  function* sweepPictures(netlifyContext: string | undefined) {
    const r2 = yield* r2In(netlifyContext);

    if (Option.isNone(r2)) {
      yield* Effect.logInfo("Picture sweep skipped: no file store here");

      return 0;
    }

    const files = makeR2Store(r2.value);
    const list = makeR2Listing(r2.value);

    const listed = yield* Effect.all(
      PICTURE_PREFIXES.map((prefix) => list(prefix))
    );

    const referenced = yield* referencedKeys;
    const now = yield* Clock.currentTimeMillis;
    const orphans = listed.flat().filter(isOrphan(referenced, now));

    const removed = yield* Effect.forEach(
      orphans,
      ({ key }) =>
        files.remove(key).pipe(
          Effect.as(true),
          Effect.catchTag("FileNotDeleted", (error) =>
            Effect.logWarning("Picture not swept", {
              cause: error.cause,
              key,
            }).pipe(Effect.as(false))
          )
        ),
      { concurrency: DELETES_AT_ONCE }
    );

    const deleted = removed.filter(Boolean).length;

    yield* Effect.logInfo("Picture sweep done", { deleted });

    return deleted;
  }
);
