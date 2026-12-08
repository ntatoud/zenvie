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
  objects: BucketObject[];
  pageSize: number;
}

const FULL_PAGE = 1000;

const bucket: Bucket = { deleted: [], objects: [], pageSize: FULL_PAGE };

const r2Server = setupServer(
  http.get(BUCKET_URL, ({ request }) => {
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
  http.delete(`${BUCKET_URL}/*`, ({ request }) => {
    bucket.deleted.push(
      decodeURIComponent(new URL(request.url).pathname).replace("/zenvie/", "")
    );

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
});
