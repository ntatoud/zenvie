import { ConfigProvider, Effect, Layer, ManagedRuntime } from "effect";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vite-plus/test";

import { sweepPicturesIn } from "#/modules/picture-sweep/index.ts";
import {
  addWish,
  createWishlist,
  FILES_URL,
  setProfilePicture,
  setWishPicture,
  signUpNext,
  testApp,
  TestDatabase,
} from "#/test/harness.ts";

const memoMap = Layer.makeMemoMapUnsafe();

const database = ManagedRuntime.make(TestDatabase, { memoMap });

const handler = testApp(TestDatabase, { memoMap });

const BUCKET_URL = "https://account.eu.r2.cloudflarestorage.com/zenvie";

const R2Keys = ConfigProvider.layer(
  ConfigProvider.fromEnvRecord({
    R2_ACCESS_KEY_ID: "key-id",
    R2_BUCKET: "zenvie",
    R2_ENDPOINT: "https://account.eu.r2.cloudflarestorage.com",
    R2_PUBLIC_URL: "https://pub-zenvie.r2.dev",
    R2_SECRET_ACCESS_KEY: "secret",
  })
);

const LONG_AGO = "2026-01-01T00:00:00.000Z";

interface BucketObject {
  readonly key: string;
  readonly lastModified: string;
}

const listing = (
  objects: readonly BucketObject[],
  nextToken?: string
) => `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <Name>zenvie</Name>
  <IsTruncated>${nextToken === undefined ? "false" : "true"}</IsTruncated>
  ${objects
    .map(
      ({ key, lastModified }) =>
        `<Contents><Key>${key}</Key><LastModified>${lastModified}</LastModified><Size>100</Size></Contents>`
    )
    .join("")}
  ${nextToken === undefined ? "" : `<NextContinuationToken>${nextToken}</NextContinuationToken>`}
</ListBucketResult>`;

interface Bucket {
  deleted: string[];
  rewritten: Map<string, string>;
  lists: number;
  objects: BucketObject[];
  pageSize: number;
}

const FULL_PAGE = 1000;

const bucket: Bucket = {
  deleted: [],
  lists: 0,
  objects: [],
  pageSize: FULL_PAGE,
  rewritten: new Map(),
};

const keyIn = (request: Request) =>
  decodeURIComponent(new URL(request.url).pathname).replace("/zenvie/", "");

const r2Server = setupServer(
  http.get(BUCKET_URL, ({ request }) => {
    bucket.lists += 1;
    const params = new URL(request.url).searchParams;
    const prefix = params.get("prefix") ?? "";
    const start = Number(params.get("continuation-token") ?? 0);
    const matching = bucket.objects.filter(({ key }) => key.startsWith(prefix));
    const end = start + bucket.pageSize;

    return HttpResponse.xml(
      listing(
        matching.slice(start, end),
        end < matching.length ? String(end) : undefined
      )
    );
  }),
  http.head(`${BUCKET_URL}/*`, ({ request }) => {
    const key = keyIn(request);

    const lastModified =
      bucket.rewritten.get(key) ??
      bucket.objects.find((object) => object.key === key)?.lastModified;

    return lastModified === undefined
      ? new HttpResponse(null, { status: 404 })
      : new HttpResponse(null, {
          headers: { "last-modified": new Date(lastModified).toUTCString() },
        });
  }),
  http.delete(`${BUCKET_URL}/*`, ({ request }) => {
    bucket.deleted.push(keyIn(request));

    return new HttpResponse(null, { status: 204 });
  })
);

const keyOf = (pictureUrl: string) => pictureUrl.replace(`${FILES_URL}/`, "");

const sweep = async (netlifyContext: string | undefined) =>
  await database.runPromise(
    sweepPicturesIn(netlifyContext).pipe(Effect.provide(R2Keys))
  );

const oldObject = (key: string) => ({ key, lastModified: LONG_AGO });

describe("the weekly sweep of unreferenced pictures", () => {
  beforeAll(() => {
    r2Server.listen({ onUnhandledFrame: "error" });
  });

  afterEach(() => {
    bucket.objects = [];
    bucket.deleted = [];
    bucket.lists = 0;
    bucket.rewritten.clear();
    bucket.pageSize = FULL_PAGE;
  });

  afterAll(() => {
    r2Server.close();
  });

  it("keeps the Profile pictures and Wish pictures a row references, and deletes an orphan", async () => {
    const owner = await signUpNext(handler, "sweep");
    const profileKey = keyOf(await setProfilePicture(handler, owner));
    const wishlist = await createWishlist(handler, owner);
    const wish = await addWish(handler, owner, wishlist.id);
    const wishKey = keyOf(await setWishPicture(handler, owner, wish.id));
    const orphan = `wish/${wish.id}/0123456789abcdef0123456789abcdef.webp`;

    bucket.objects = [profileKey, wishKey, orphan].map(oldObject);

    const deleted = await sweep("production");

    expect(bucket.deleted).toStrictEqual([orphan]);
    expect(deleted).toBe(1);
  });

  it("keeps an orphan written less than a day ago, whose row may not have committed yet", async () => {
    const owner = await signUpNext(handler, "sweep");
    const young = `profile/${owner.id}/0123456789abcdef0123456789abcdef.webp`;

    bucket.objects = [{ key: young, lastModified: new Date().toISOString() }];

    const deleted = await sweep("production");

    expect(bucket.deleted).toStrictEqual([]);
    expect(deleted).toBe(0);
  });

  it("deletes the orphans of every page of the listing", async () => {
    const orphans = ["a", "b", "c"].map(
      (name) => `profile/${name}/0123456789abcdef0123456789abcdef.webp`
    );

    bucket.objects = orphans.map(oldObject);
    bucket.pageSize = 2;

    await sweep("production");

    expect(bucket.deleted.toSorted()).toStrictEqual(orphans);
  });

  it.each(["deploy-preview", "branch-deploy", undefined])(
    "does nothing in a bundle run for %s, where the file store is a placeholder",
    async (netlifyContext) => {
      bucket.objects = [
        oldObject("profile/a/0123456789abcdef0123456789abcdef.webp"),
      ];

      const deleted = await sweep(netlifyContext);

      expect({
        deleted,
        lists: bucket.lists,
        removed: bucket.deleted,
      }).toStrictEqual({
        deleted: 0,
        lists: 0,
        removed: [],
      });
    }
  );

  it("keeps an orphan written again since the listing, its row about to commit", async () => {
    const owner = await signUpNext(handler, "sweep");
    const reuploaded = `profile/${owner.id}/0123456789abcdef0123456789abcdef.webp`;

    bucket.objects = [oldObject(reuploaded)];
    bucket.rewritten.set(reuploaded, new Date().toISOString());

    const deleted = await sweep("production");

    expect({ deleted, removed: bucket.deleted }).toStrictEqual({
      deleted: 0,
      removed: [],
    });
  });
});
