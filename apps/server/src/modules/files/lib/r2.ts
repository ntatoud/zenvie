import { AwsClient } from "aws4fetch";
import { Duration, Effect, Redacted } from "effect";

import type { R2Config } from "#/env.ts";
import { FileNotDeleted } from "#/modules/files/lib/file-not-deleted.ts";
import { FileNotStored } from "#/modules/files/lib/file.ts";
import type { StoredFile } from "#/modules/files/lib/file.ts";

const FOREVER = "public, max-age=31536000, immutable";

const REQUEST_TIMEOUT = Duration.fromInputUnsafe("10 seconds");

const withoutTrailingSlash = (url: URL) => url.href.replace(/\/$/u, "");

const R2_RETRIES = 2;

const timedOut = new Error("R2 timed out");

/**
 * The file store on R2, through its S3 API. Objects are written cached
 * forever, since their key changes with their bytes and `r2.dev` has no CDN
 * cache (ADR 0018).
 */
export const makeR2Store = (r2: R2Config) => {
  const client = new AwsClient({
    accessKeyId: r2.accessKeyId,
    region: "auto",
    retries: R2_RETRIES,
    secretAccessKey: Redacted.value(r2.secretAccessKey),
    service: "s3",
  });

  const bucketUrl = `${withoutTrailingSlash(r2.endpoint)}/${r2.bucket}`;
  const publicUrl = withoutTrailingSlash(r2.publicUrl);

  const send = <E>(
    key: string,
    init: RequestInit,
    failure: (cause: unknown) => E
  ) =>
    Effect.tryPromise({
      catch: failure,
      try: async (signal) => {
        const response = await client.fetch(`${bucketUrl}/${key}`, {
          ...init,
          signal,
        });

        if (!response.ok) {
          throw new Error(`R2 answered ${response.status} to ${init.method}`);
        }
      },
    }).pipe(
      Effect.timeoutOrElse({
        duration: REQUEST_TIMEOUT,
        orElse: () => Effect.fail(failure(timedOut)),
      })
    );

  return {
    put: (key: string, { bytes, contentType }: StoredFile) =>
      send(
        key,
        {
          body: new Uint8Array(bytes),
          headers: { "cache-control": FOREVER, "content-type": contentType },
          method: "PUT",
        },
        (cause) => new FileNotStored({ cause, key })
      ).pipe(Effect.withSpan("FileStore.put")),
    remove: (key: string) =>
      send(
        key,
        { method: "DELETE" },
        (cause) => new FileNotDeleted({ cause, key })
      ).pipe(Effect.withSpan("FileStore.remove")),
    urlOf: (key: string) => `${publicUrl}/${key}`,
  };
};
