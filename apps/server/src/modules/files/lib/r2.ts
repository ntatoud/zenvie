import { AwsClient } from "aws4fetch";
import { Duration, Effect, Redacted } from "effect";

import type { R2Config } from "#/env.ts";
import { FileNotDeleted } from "#/modules/files/lib/file-not-deleted.ts";
import { FileNotRead } from "#/modules/files/lib/file-not-read.ts";
import { FileNotStored } from "#/modules/files/lib/file.ts";
import type { StoredFile } from "#/modules/files/lib/file.ts";
import { FilesNotListed, parseListing } from "#/modules/files/lib/listing.ts";
import type { ListedFile } from "#/modules/files/lib/listing.ts";

const FOREVER = "public, max-age=31536000, immutable";

const REQUEST_TIMEOUT = Duration.fromInputUnsafe("10 seconds");

const withoutTrailingSlash = (url: URL) => url.href.replace(/\/$/u, "");

const R2_RETRIES = 2;

const timedOut = new Error("R2 timed out");

const ignoreBody = async (response: Response) => {
  await response.body?.cancel();
};

const connect = (r2: R2Config) => {
  const client = new AwsClient({
    accessKeyId: r2.accessKeyId,
    region: "auto",
    retries: R2_RETRIES,
    secretAccessKey: Redacted.value(r2.secretAccessKey),
    service: "s3",
  });

  const bucketUrl = `${withoutTrailingSlash(r2.endpoint)}/${r2.bucket}`;

  return <E, A>(
    path: string,
    init: RequestInit,
    failure: (cause: unknown) => E,
    read: (response: Response) => Promise<A> | A
  ) =>
    Effect.tryPromise({
      catch: failure,
      try: async (signal) => {
        const response = await client.fetch(`${bucketUrl}${path}`, {
          ...init,
          signal,
        });

        if (!response.ok) {
          throw new Error(`R2 answered ${response.status} to ${init.method}`);
        }

        return await read(response);
      },
    }).pipe(
      Effect.timeoutOrElse({
        duration: REQUEST_TIMEOUT,
        orElse: () => Effect.fail(failure(timedOut)),
      })
    );
};

/**
 * The file store on R2, through its S3 API. Objects are written cached
 * forever, since their key changes with their bytes and `r2.dev` has no CDN
 * cache (ADR 0018); a copy keeps its source's headers, so it is cached too.
 */
export const makeR2Store = (r2: R2Config) => {
  const send = connect(r2);
  const publicUrl = withoutTrailingSlash(r2.publicUrl);

  return {
    copy: (from: string, to: string) =>
      send(
        `/${to}`,
        {
          headers: { "x-amz-copy-source": `/${r2.bucket}/${from}` },
          method: "PUT",
        },
        (cause) => new FileNotStored({ cause, key: to }),
        ignoreBody
      ).pipe(Effect.withSpan("FileStore.copy")),
    put: (key: string, { bytes, contentType }: StoredFile) =>
      send(
        `/${key}`,
        {
          body: new Uint8Array(bytes),
          headers: { "cache-control": FOREVER, "content-type": contentType },
          method: "PUT",
        },
        (cause) => new FileNotStored({ cause, key }),
        ignoreBody
      ).pipe(Effect.withSpan("FileStore.put")),
    remove: (key: string) =>
      send(
        `/${key}`,
        { method: "DELETE" },
        (cause) => new FileNotDeleted({ cause, key }),
        ignoreBody
      ).pipe(Effect.withSpan("FileStore.remove")),
    urlOf: (key: string) => `${publicUrl}/${key}`,
  };
};

/** Reads the R2 bucket: the objects under a prefix, page after page, and when one was last written. */
export const makeR2Listing = (r2: R2Config) => {
  const send = connect(r2);

  const listPage = (prefix: string, token: string | undefined) => {
    const query = new URLSearchParams({ "list-type": "2", prefix });

    if (token !== undefined) {
      query.set("continuation-token", token);
    }

    return send(
      `?${query.toString()}`,
      { method: "GET" },
      (cause) => new FilesNotListed({ cause, prefix }),
      async (response) => parseListing(await response.text())
    );
  };

  return {
    lastModifiedOf: (key: string) =>
      send(
        `/${key}`,
        { method: "HEAD" },
        (cause) => new FileNotRead({ cause, key }),
        (response) =>
          new Date(response.headers.get("last-modified") ?? Number.NaN)
      ).pipe(Effect.withSpan("FileStore.lastModifiedOf")),
    list: Effect.fn("FileStore.list")(function* list(prefix: string) {
      const files: ListedFile[] = [];
      let token: string | undefined;

      do {
        const page = yield* listPage(prefix, token);

        files.push(...page.files);
        token = page.nextToken;
      } while (token !== undefined);

      return files;
    }),
  };
};
