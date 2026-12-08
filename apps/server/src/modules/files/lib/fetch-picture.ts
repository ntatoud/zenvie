import http from "node:http";
import https from "node:https";

import type { Duration } from "effect";
import { Effect, Schema } from "effect";

import {
  isPublicAddress,
  literalAddressOf,
  publicLookup,
} from "#/modules/files/lib/public-address.ts";

/** Why a picture's address gave no image, for the logs. */
export class PictureNotFetched extends Schema.TaggedError<
  PictureNotFetched,
  { readonly brand: unique symbol }
>()("PictureNotFetched", { reason: Schema.String }) {}

const HTTP_OK = 200;

const MOVED_PERMANENTLY = 301;
const FOUND = 302;
const SEE_OTHER = 303;
const TEMPORARY_REDIRECT = 307;
const PERMANENT_REDIRECT = 308;

const REDIRECTS = new Set([
  MOVED_PERMANENTLY,
  FOUND,
  SEE_OTHER,
  TEMPORARY_REDIRECT,
  PERMANENT_REDIRECT,
]);

const MAX_REDIRECTS = 5;

const notFetched = (reason: string) =>
  Effect.fail(new PictureNotFetched({ reason }));

type Answer =
  | { readonly _tag: "Image"; readonly bytes: Uint8Array }
  | { readonly _tag: "Redirect"; readonly location: string };

const refusalOf = (response: http.IncomingMessage, maxBytes: number) => {
  const status = response.statusCode ?? 0;
  const contentType = response.headers["content-type"] ?? "";

  if (status !== HTTP_OK) {
    return `answered ${status}`;
  }

  if (!contentType.startsWith("image/")) {
    return `sent ${contentType || "no content type"}`;
  }

  return Number(response.headers["content-length"] ?? 0) > maxBytes
    ? "declared too many bytes"
    : null;
};

const readImage = (
  response: http.IncomingMessage,
  maxBytes: number,
  resume: (effect: Effect.Effect<Answer, PictureNotFetched>) => void
) => {
  const chunks: Buffer[] = [];
  let length = 0;

  response.on("data", (chunk: Buffer) => {
    length += chunk.length;

    if (length > maxBytes) {
      response.destroy();
      resume(notFetched("sent too many bytes"));

      return;
    }

    chunks.push(chunk);
  });
  response.on("end", () => {
    resume(
      Effect.succeed({
        _tag: "Image",
        bytes: new Uint8Array(Buffer.concat(chunks)),
      })
    );
  });
  response.on("error", (error) => {
    resume(notFetched(error.message));
  });
};

const get = (url: URL, maxBytes: number) =>
  Effect.callback<Answer, PictureNotFetched>((resume, signal) => {
    const client = url.protocol === "https:" ? https : http;

    const request = client.get(
      url,
      { headers: { accept: "image/*" }, lookup: publicLookup, signal },
      (response) => {
        const { location } = response.headers;

        if (REDIRECTS.has(response.statusCode ?? 0) && location !== undefined) {
          response.resume();
          resume(Effect.succeed({ _tag: "Redirect", location }));

          return;
        }

        const refusal = refusalOf(response, maxBytes);

        if (refusal !== null) {
          response.destroy();
          resume(notFetched(refusal));

          return;
        }

        readImage(response, maxBytes, resume);
      }
    );

    request.on("error", (error) => {
      resume(notFetched(error.message));
    });
  });

const publicUrl = (address: string, base?: URL) =>
  Effect.gen(function* checkedUrl() {
    const url = URL.parse(address, base);

    if (
      url === null ||
      (url.protocol !== "http:" && url.protocol !== "https:")
    ) {
      return yield* notFetched("not an http(s) address");
    }

    const literal = literalAddressOf(url);

    if (literal !== null && !isPublicAddress(literal)) {
      return yield* notFetched("not a public address");
    }

    return url;
  });

const follow = (
  url: URL,
  maxBytes: number,
  redirects: number
): Effect.Effect<Uint8Array, PictureNotFetched> =>
  get(url, maxBytes).pipe(
    Effect.flatMap((answer) => {
      if (answer._tag === "Image") {
        return Effect.succeed(answer.bytes);
      }

      if (redirects >= MAX_REDIRECTS) {
        return notFetched("redirected too many times");
      }

      return publicUrl(answer.location, url).pipe(
        Effect.flatMap((next) => follow(next, maxBytes, redirects + 1))
      );
    })
  );

/**
 * The image at `address`, fetched by the server alone: only from a public
 * `http(s)` address, checked again after every redirect and at connection, so
 * no host can resolve to a private one; an image content type, at most
 * `maxBytes`, all within `timeout`.
 */
export const fetchPicture = (
  address: string,
  {
    maxBytes,
    timeout,
  }: { readonly maxBytes: number; readonly timeout: Duration.Input }
) =>
  publicUrl(address).pipe(
    Effect.flatMap((url) => follow(url, maxBytes, 0)),
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () => notFetched("timed out"),
    })
  );
