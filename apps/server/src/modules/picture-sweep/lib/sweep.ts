import { Clock, Duration, Effect, Option } from "effect";

import { r2In } from "#/env.ts";
import { makeR2Listing, makeR2Store } from "#/modules/files/index.ts";
import type { ListedFile } from "#/modules/files/index.ts";
import { referencedKeys } from "#/modules/picture-sweep/lib/referenced.ts";

const PICTURE_PREFIXES = ["profile/", "wish/"] as const;

const YOUNGEST_SWEPT = Duration.days(1);

const DELETES_AT_ONCE = 4;

const isOld = (now: number) => (lastModified: Date) =>
  now - lastModified.getTime() > Duration.toMillis(YOUNGEST_SWEPT);

const isOrphan =
  (referenced: ReadonlySet<string>, now: number) => (file: ListedFile) =>
    isOld(now)(file.lastModified) && !referenced.has(file.key);

const notSwept = (key: string, cause: unknown) =>
  Effect.logWarning("Picture not swept", { cause, key }).pipe(Effect.as(false));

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
    const { lastModifiedOf, list } = makeR2Listing(r2.value);

    const listed = yield* Effect.all(
      PICTURE_PREFIXES.map((prefix) => list(prefix))
    );

    const referenced = yield* referencedKeys;
    const now = yield* Clock.currentTimeMillis;
    const orphans = listed.flat().filter(isOrphan(referenced, now));

    const removed = yield* Effect.forEach(
      orphans,
      ({ key }) =>
        lastModifiedOf(key).pipe(
          Effect.map(isOld(now)),
          Effect.flatMap((stillOld) =>
            stillOld
              ? files.remove(key).pipe(Effect.as(true))
              : Effect.succeed(false)
          ),
          Effect.catchTags({
            FileNotDeleted: (error) => notSwept(key, error.cause),
            FilesNotListed: (error) => notSwept(key, error.cause),
          })
        ),
      { concurrency: DELETES_AT_ONCE }
    );

    const deleted = removed.filter(Boolean).length;

    yield* Effect.logInfo("Picture sweep done", { deleted });

    return deleted;
  }
);
