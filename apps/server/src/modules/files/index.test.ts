import { createHash } from "node:crypto";
import { once } from "node:events";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

import { Effect, Exit, Redacted, Schema } from "effect";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import {
  WISH_PICTURE_MAX_BYTES,
  WISH_PICTURE_MAX_SIDE,
} from "@zenvie/contracts/wishlists/wish-picture";

import {
  makeR2Store,
  placeholderStore,
  PictureCopier,
  STATIC_PICTURES,
} from "#/modules/files/index.ts";

const PICTURES = path.resolve(
  import.meta.dirname,
  "../../../../web/public/pictures"
);

const r2 = makeR2Store({
  accessKeyId: "key-id",
  bucket: "zenvie",
  endpoint: new URL("https://account.eu.r2.cloudflarestorage.com"),
  publicUrl: new URL("https://pub-zenvie.r2.dev/"),
  secretAccessKey: Redacted.make("secret"),
});

interface R2Call {
  readonly authorization: string | null;
  readonly body: Uint8Array;
  readonly cacheControl: string | null;
  readonly contentType: string | null;
  readonly method: string;
  readonly url: string;
}

const calls: R2Call[] = [];

const OBJECT_URL = "https://account.eu.r2.cloudflarestorage.com/zenvie/*";

const record = async ({ request }: { readonly request: Request }) => {
  calls.push({
    authorization: request.headers.get("authorization"),
    body: new Uint8Array(await request.arrayBuffer()),
    cacheControl: request.headers.get("cache-control"),
    contentType: request.headers.get("content-type"),
    method: request.method,
    url: request.url,
  });

  return request.url.includes("missing")
    ? new HttpResponse(null, { status: 403 })
    : new HttpResponse(null, { status: 200 });
};

const r2Server = setupServer(
  http.put(OBJECT_URL, record),
  http.delete(OBJECT_URL, record)
);

describe("the R2 file store", () => {
  beforeAll(() => {
    r2Server.listen({ onUnhandledFrame: "error" });
  });

  afterAll(() => {
    r2Server.close();
  });

  it("puts an object in the bucket, signed, cached forever, with its content type", async () => {
    const bytes = new Uint8Array([1, 2, 3]);

    await Effect.runPromise(
      r2.put("profile/u/h.webp", { bytes, contentType: "image/webp" })
    );

    expect(calls.at(-1)).toMatchObject({
      body: bytes,
      cacheControl: "public, max-age=31536000, immutable",
      contentType: "image/webp",
      method: "PUT",
      url: "https://account.eu.r2.cloudflarestorage.com/zenvie/profile/u/h.webp",
    });
    expect(calls.at(-1)?.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=key-id\//u
    );
  });

  it("deletes an object from the bucket", async () => {
    await Effect.runPromise(r2.remove("profile/u/h.webp"));

    expect(calls.at(-1)).toMatchObject({
      method: "DELETE",
      url: "https://account.eu.r2.cloudflarestorage.com/zenvie/profile/u/h.webp",
    });
  });

  it("fails a delete R2 refuses with FileNotDeleted", async () => {
    const exit = await Effect.runPromiseExit(r2.remove("profile/u/missing"));

    expect(Exit.isFailure(exit) && exit.cause.reasons[0]).toMatchObject({
      error: { _tag: "FileNotDeleted", key: "profile/u/missing" },
    });
  });

  it("builds an object's URL on the public URL", () => {
    expect(r2.urlOf("profile/u/h.webp")).toBe(
      "https://pub-zenvie.r2.dev/profile/u/h.webp"
    );
  });
});

const hashOf = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex").slice(0, 32);

describe("the placeholder file store", () => {
  it("points a key at the static picture of its name", () => {
    expect(placeholderStore.urlOf(`profile/u/${STATIC_PICTURES[0]}`)).toBe(
      `/pictures/${STATIC_PICTURES[0]}`
    );
  });

  it("points any other key at the generic placeholder", () => {
    expect(placeholderStore.urlOf("profile/u/unknown.webp")).toBe(
      "/pictures/placeholder.webp"
    );
  });

  it("names pictures the web app serves, by the hash of their bytes", async () => {
    const served = await readdir(PICTURES);

    expect(served.toSorted()).toStrictEqual(
      [...STATIC_PICTURES, "placeholder.webp"].toSorted()
    );

    const named = await Promise.all(
      STATIC_PICTURES.map(
        async (name) =>
          `${hashOf(await readFile(path.join(PICTURES, name)))}.webp`
      )
    );

    expect(named).toStrictEqual([...STATIC_PICTURES]);
  });
});

describe("the copy of a picture from an address", () => {
  it("never connects to a host whose name resolves to a loopback address", async () => {
    let hits = 0;

    const local = createServer((_request, response) => {
      hits += 1;
      response.writeHead(200, { "content-type": "image/png" }).end();
    });

    local.listen(0, "127.0.0.1");
    await once(local, "listening");

    const { port } = Schema.decodeUnknownSync(
      Schema.Struct({ port: Schema.Finite })
    )(local.address());

    const exit = await Effect.runPromiseExit(
      PictureCopier.use(({ copy }) =>
        copy(`http://localhost:${port}/bike.png`, {
          maxBytes: WISH_PICTURE_MAX_BYTES,
          maxSide: WISH_PICTURE_MAX_SIDE,
        })
      ).pipe(Effect.provide(PictureCopier.layer))
    );

    local.close();

    expect(Exit.isFailure(exit) && exit.cause.reasons[0]).toMatchObject({
      error: { _tag: "PictureNotCopied" },
    });
    expect(hits).toBe(0);
  });
});
