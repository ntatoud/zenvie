import { Context, Duration, Effect, Layer } from "effect";

import { PictureNotCopied } from "@zenvie/contracts/wishlists/wish-picture";

import { fetchPicture } from "#/modules/files/lib/fetch-picture.ts";
import { fitToWebp } from "#/modules/files/lib/fit-to-webp.ts";
import type { PictureLimits } from "#/modules/files/lib/fit-to-webp.ts";
import type { PictureCopyFailed } from "#/modules/files/lib/picture-copy-failed.ts";

const MAX_FETCHED_BYTES = 5_242_880;

const FETCH_TIMEOUT = Duration.fromInputUnsafe("10 seconds");

const logReason = ({ reason }: PictureCopyFailed) =>
  Effect.logInfo("Picture not copied", { reason });

const makePictureCopier = (timeout: Duration.Input) => {
  const copyOrWhy = (address: string, limits: PictureLimits) =>
    fetchPicture(address, { maxBytes: MAX_FETCHED_BYTES, timeout }).pipe(
      Effect.flatMap((fetched) => fitToWebp(fetched, limits))
    );

  return Effect.succeed({
    copy: (address: string, limits: PictureLimits) =>
      copyOrWhy(address, limits).pipe(
        Effect.tapError(logReason),
        Effect.mapError(() => PictureNotCopied.make({})),
        Effect.withSpan("PictureCopier.copy")
      ),
    copyOrWhy: (address: string, limits: PictureLimits) =>
      copyOrWhy(address, limits).pipe(
        Effect.withSpan("PictureCopier.copyOrWhy")
      ),
  });
};

/**
 * Copies a picture from its address on the web (ADR 0017): the server fetches
 * it, never the browser, from a public address only, within 5 MB and 10 s,
 * then fits it and encodes it as WebP, so the copy never changes or disappears
 * with its source.
 */
export class PictureCopier extends Context.Service<PictureCopier>()(
  "@zenvie/server/files/PictureCopier",
  {
    make: makePictureCopier(FETCH_TIMEOUT),
  }
) {
  static readonly layer = Layer.effect(PictureCopier, PictureCopier.make);

  /** One that gives up on a source after `timeout`, for a test of a slow one. */
  static readonly within = (timeout: Duration.Input) =>
    Layer.effect(PictureCopier, makePictureCopier(timeout));
}
