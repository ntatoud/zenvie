import { openAsBlob } from "node:fs";

import { PgliteClient } from "@effect/sql-pglite";
import { ConfigProvider, Effect, Layer, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { SqlClient } from "effect/sql";
import { afterAll, beforeAll, inject } from "vite-plus/test";

import { DEV_USER_PASSWORD } from "@zenvie/contracts/auth/dev-sign-in";
import { Circle } from "@zenvie/contracts/circles/circle";
import type { FeatureFlag } from "@zenvie/contracts/feature-flags/feature-flag";
import { InviteLink } from "@zenvie/contracts/friends/friend";
import { HTTP_CREATED } from "@zenvie/contracts/http-status";
import { ProfilePictureUrl } from "@zenvie/contracts/profile-pictures/profile-picture";
import {
  FriendWishlistList,
  OpenedFriendWishlist,
} from "@zenvie/contracts/wishlists/friend-wishlist";
import { OwnedWish } from "@zenvie/contracts/wishlists/wish";
import { Wishlist } from "@zenvie/contracts/wishlists/wishlist";

import { AppLayer } from "#/app.ts";
import { nameTransforms } from "#/modules/database/index.ts";
import { EmailNotSent, Emails } from "#/modules/emails/index.ts";
import type { Email } from "#/modules/emails/index.ts";
import { FeatureFlags } from "#/modules/feature-flags/index.ts";
import {
  FileNotDeleted,
  FileNotStored,
  FileStore,
  PictureCopier,
} from "#/modules/files/index.ts";
import type { StoredFile } from "#/modules/files/index.ts";
import { profilePictureKey } from "#/modules/profile-pictures/index.ts";
import { wishPictureKey } from "#/modules/wish-pictures/index.ts";
import type { Templates } from "#/test/templates.ts";
import { lazyWebHandler } from "#/web-handler.ts";

export { hasRacePostgres, makeRaceDatabase } from "#/test/postgres.ts";

const fromTemplate = (template: keyof Templates) =>
  Layer.unwrap(
    Effect.promise(
      async () => await openAsBlob(inject("databaseTemplates")[template])
    ).pipe(
      Effect.map((loadDataDir) =>
        PgliteClient.layer({ ...nameTransforms, loadDataDir })
      )
    )
  ).pipe(Layer.orDie);

/** A fresh database, no migration applied. */
export const EmptyDatabase = fromTemplate("empty");

/**
 * A fresh database, every migration applied, configured as the server's
 * client: Postgres compiled to WebAssembly, so no server is needed.
 */
export const TestDatabase = fromTemplate("migrated");

/** A fresh database holding the dev Users, as after `pnpm db:seed`. */
export const SeededDatabase = fromTemplate("seeded");

/** `database`, with each of `flags` turned on before the first request. */
export const withFlagsOn = (
  flags: readonly (typeof FeatureFlag.Type)[],
  database: Layer.Layer<SqlClient.SqlClient> = TestDatabase
) =>
  Layer.effectDiscard(
    FeatureFlags.use((featureFlags) =>
      Effect.forEach(flags, (flag) => featureFlags.set(flag, true), {
        discard: true,
      })
    )
  ).pipe(Layer.provide(FeatureFlags.layer), Layer.provideMerge(database));

export const TEST_APP_URL = "http://localhost:3000";

const TestEnv = ConfigProvider.layer(
  ConfigProvider.fromEnvRecord({ APP_URL: TEST_APP_URL })
);

/** `Emails` that records each email in `sent` instead of sending it. */
export const recordedEmails = () => {
  const sent: Email[] = [];

  const layer = Layer.succeed(Emails, {
    send: (email) =>
      Effect.sync(() => {
        sent.push(email);
      }),
  });

  return { layer, sent };
};

const TestEmails = recordedEmails().layer;

export const FILES_URL = "https://files.zenvie.test";

interface Deletion {
  readonly key: string;
  readonly referenced: boolean;
}

const pictureKeyOf = {
  profile: profilePictureKey,
  wish: wishPictureKey,
};

/**
 * A `FileStore` that stores nothing, as the placeholder, and records each
 * object it is given in `stored` and each delete in `deleted`; `held` is the
 * keys a real store would still hold. A delete is `referenced` while a User or
 * a Wish still names its key. Its URLs are `FILES_URL` and the key. With `failDeletes`, every delete fails; with `failCopies`, every copy stores its object, then fails.
 */
export const recordedFiles = ({
  failDeletes = false,
  failCopies = false,
} = {}) => {
  const stored: (StoredFile & { readonly key: string })[] = [];
  const deleted: Deletion[] = [];
  const held = new Set<string>();

  const layer = Layer.effect(
    FileStore,
    Effect.gen(function* recordingFileStore() {
      const sql = yield* SqlClient.SqlClient;

      return {
        copy: (from: string, to: string) =>
          Effect.gen(function* copy() {
            const source = stored.findLast(({ key }) => key === from);

            if (source === undefined || !held.has(from)) {
              return yield* new FileNotStored({
                cause: new Error("No such key"),
                key: to,
              });
            }

            stored.push({ ...source, key: to });
            held.add(to);

            return yield* failCopies
              ? Effect.fail(
                  new FileNotStored({
                    cause: new Error("R2 timed out"),
                    key: to,
                  })
                )
              : Effect.void;
          }),
        put: (key: string, file: StoredFile) =>
          Effect.sync(() => {
            stored.push({ ...file, key });
            held.add(key);
          }),
        remove: (key: string) =>
          Effect.gen(function* remove() {
            const pictures = yield* sql<{
              readonly hash: string;
              readonly id: string;
              readonly kind: keyof typeof pictureKeyOf;
            }>`
              SELECT 'profile' AS kind, id, picture_hash AS hash FROM users
              WHERE picture_hash IS NOT NULL
              UNION ALL
              SELECT 'wish' AS kind, id, picture_hash AS hash FROM wishes
              WHERE picture_hash IS NOT NULL`.pipe(Effect.orDie);

            deleted.push({
              key,
              referenced: pictures.some(
                ({ hash, id, kind }) => pictureKeyOf[kind](id, hash) === key
              ),
            });

            if (!failDeletes) {
              held.delete(key);
            }

            return yield* failDeletes
              ? Effect.fail(
                  new FileNotDeleted({ cause: new Error("R2 is down"), key })
                )
              : Effect.void;
          }),
        urlOf: (key: string) => `${FILES_URL}/${key}`,
      };
    })
  );

  return { deleted, held, layer, stored };
};

const TestFiles = recordedFiles().layer;

export const FailingEmails = Layer.succeed(Emails, {
  send: () =>
    Effect.fail(new EmailNotSent({ cause: new Error("SMTP is down") })),
});

/**
 * The app as the host builds it (`src/handler.ts`) on `database`, disposed
 * after the file's tests: its request handler. Lazy, so the database boots in
 * the file's first hook, not when the describe block is collected.
 */
export const testApp = <E = never>(
  database: Layer.Layer<SqlClient.SqlClient, E> = TestDatabase,
  {
    emails = TestEmails,
    env = TestEnv,
    files = TestFiles,
    layers = [],
    memoMap,
    pictureCopier = PictureCopier.layer,
    routes = AppLayer,
  }: {
    readonly emails?: typeof TestEmails;
    readonly env?: typeof TestEnv;
    readonly files?: typeof TestFiles;
    readonly layers?: readonly Layer.Layer<never>[];
    readonly memoMap?: Layer.MemoMap;
    readonly pictureCopier?: typeof PictureCopier.layer;
    readonly routes?: typeof AppLayer;
  } = {}
) => {
  const { handler, dispose } = lazyWebHandler(() =>
    HttpRouter.toWebHandler(
      routes.pipe(
        Layer.provide(files),
        Layer.provide([database, env, emails, pictureCopier, ...layers])
      ),
      { disableLogger: true, memoMap }
    )
  );

  beforeAll(async () => {
    await handler(new Request(`${TEST_APP_URL}/api/health`));
    await handler(signInRequest({ email: "warm-up@zenvie.dev" }));
  });
  afterAll(dispose);

  return handler;
};

/** What the web app sends: its own origin, and the CSRF header of its client. */
export const browserHeaders = {
  "content-type": "application/json",
  origin: TEST_APP_URL,
  "x-effect-auth-csrf": "1",
};

/** A value of a JSON body: what `JSON.stringify` sends as is. */
type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export type ApiBody = Readonly<Record<string, JsonValue>>;

/**
 * A request to the API as the web app sends it: `method` on `/api<path>`,
 * with the Session `cookie` when given and `body` as JSON.
 */
export const apiRequest = (
  method: string,
  path: string,
  cookie?: string,
  body?: ApiBody
) => {
  const headers = new Headers(browserHeaders);

  if (cookie !== undefined) {
    headers.set("cookie", cookie);
  }

  const init: RequestInit = { headers, method };

  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  return new Request(`${TEST_APP_URL}/api${path}`, init);
};

let handles = 0;

/** A Sign-up request, as the web app sends it; a Handle no other test takes by default. */
export const signUpRequest = (body: {
  readonly email: string;
  readonly displayName: string;
  readonly handle?: string;
  readonly password: string;
}) => {
  handles += 1;

  return new Request(`${TEST_APP_URL}/api/auth/sign-up`, {
    body: JSON.stringify({ handle: `user_${handles}`, ...body }),
    headers: browserHeaders,
    method: "POST",
  });
};

export const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

/** A Sign-in request to yielded's endpoint, by email; a dev User's password by default. */
export const signInRequest = (body: {
  readonly email: string;
  readonly password?: string;
}) =>
  new Request(`${TEST_APP_URL}/api/auth/signIn`, {
    body: JSON.stringify({
      payload: {
        email: body.email,
        password: body.password ?? DEV_USER_PASSWORD,
      },
    }),
    headers: browserHeaders,
    method: "POST",
  });

const HTTP_OK = 200;

/** What answers a test's requests: the app's web handler. */
type Handler = (request: Request) => Promise<Response>;

export const TEST_PASSWORD = "correct horse battery";

export interface TestUser {
  readonly cookie: string;
  readonly email: string;
  readonly handle: string;
  readonly id: string;
}

const decodeUserId = Schema.decodeUnknownSync(
  Schema.Struct({ id: Schema.String })
);

const decodeInviteLink = Schema.decodeUnknownSync(InviteLink);

const answered = async (handler: Handler, request: Request, status: number) => {
  const response = await handler(request);

  if (response.status !== status) {
    throw new Error(
      `${request.method} ${request.url} answered ${response.status}, not ${status}`
    );
  }

  return response;
};

export const signUpUser = async (
  handler: Handler,
  handle: string,
  displayName = handle
) => {
  const email = `${handle}@example.com`;

  const response = await answered(
    handler,
    signUpRequest({ displayName, email, handle, password: TEST_PASSWORD }),
    HTTP_CREATED
  );

  const { id } = decodeUserId(await response.json());

  return { cookie: cookiesOf(response), email, handle, id };
};

/** Makes the two Users Friends: `invitee` accepts `inviter`'s invite link. */
export const befriendUsers = async (
  handler: Handler,
  inviter: Pick<TestUser, "cookie">,
  invitee: Pick<TestUser, "cookie">
) => {
  const link = await answered(
    handler,
    apiRequest("GET", "/friends/invite-link", inviter.cookie),
    HTTP_OK
  );

  const { token } = decodeInviteLink(await link.json());

  await answered(
    handler,
    apiRequest("POST", `/invites/${token}/accept`, invitee.cookie),
    HTTP_OK
  );
};

/** A 256×256 lossy WebP (`VP8 `), a Profile picture as a browser's canvas encodes it. */
export const PROFILE_PICTURE = Uint8Array.from(
  Buffer.from(
    "UklGRsACAABXRUJQVlA4ILQCAADQGwCdASoAAQABPp1Oo04lpCMiICgAsBOJZ27g1X+C//i/R/YP858bvAOED9/n+7vyAKaU/eeoqfvPUAb/CFJ//4QpJf9Z//JyX99//////B//3f//mLf///k////8iOLP/bb1P/2LP//WX/xf//V7n///xf/+D///////h7//2f///g///+X/Wc8f/////g/6X//KX//5O///9RP////2f/+t/Hrf8tbf2WTf/+9fN////+5///vark7g/zv/+Q/QPwIoi/3dqs5EIREUGus3+REREQ5xEQREREQyIoEiIiIiGREREAAA/pkFf/5cl/b9/NTYx7ecH7LvzniAv10VzBu/2T9f/KO1vCphzbVW0Ni0iZdyxx3ZXdrY/5Rbhs72dAo6M2WxKAGTOOJMcimYVXpMv3Wbz0Wh9aX3HXJiIKvIo7y/OgyZKSzj/xrzad6rDwH7XXNLRI54T9LVUOcx7iIlDeQhOd9ZeaWl2YqyFcksxvpnExc1SPUfrxOaUJ4QDJ30ZsLCe6Ha6NDrrcD58VNP5JNjzSVT+07tnFs4RYQ4v+TTlMkuZx5lpjpr7whNcAjiyMLJs1h7K2HoZX/QaPfmoZw7YHDXrtbbiaVQsd1NyBnbq96u+5S3UgHL9sIB6boy34hbUZJQaV+BgLw/i/BxhV87VeKGJphitR+7xqniDp1FDuRYzMSqzOrpioGbQQ2uVU+vpsW4cfRqSzsbxi2gJvTZ8ujZ7Ljrj+4WQar8B6fxHzXIVWuVW3Z3G44a01z6rhKiS2fXrLBYVu2NjabDBX25abXzQcRTJiM/6+azi3W2OjCDZZgAtEWMzEqunORnS14mp5g/YXsvqo/46AAMqgzLeM0iyoMHrg/fJCwYAAAKUZNf/vljAZOpGXwAAAAWcgd0gAAAAMg0AAAAAAAAAA==",
    "base64"
  )
);

const decodePictureUrl = Schema.decodeUnknownSync(ProfilePictureUrl);

export const pictureRequest = (
  cookie: string | undefined,
  path: string,
  body: Uint8Array<ArrayBuffer>
) => {
  const headers = new Headers(browserHeaders);
  headers.set("content-type", "image/webp");

  if (cookie !== undefined) {
    headers.set("cookie", cookie);
  }

  return new Request(`${TEST_APP_URL}/api${path}`, {
    body,
    headers,
    method: "PUT",
  });
};

export const profilePictureRequest = (
  cookie: string | undefined,
  body: Uint8Array<ArrayBuffer>
) => pictureRequest(cookie, "/me/picture", body);

/** Gives `user` a Profile picture, `PROFILE_PICTURE` by default: its URL. */
export const setProfilePicture = async (
  handler: Handler,
  user: Pick<TestUser, "cookie">,
  body: Uint8Array<ArrayBuffer> = PROFILE_PICTURE
) => {
  const response = await answered(
    handler,
    profilePictureRequest(user.cookie, body),
    HTTP_OK
  );

  return decodePictureUrl(await response.json()).pictureUrl;
};

export const wishPicturePath = (wishId: string, secret = false) =>
  `/${secret ? "secret-wishes" : "wishes"}/${wishId}/picture`;

/** Gives a Wish a picture, `PROFILE_PICTURE` by default: its URL. */
export const setWishPicture = async (
  handler: Handler,
  user: Pick<TestUser, "cookie">,
  wishId: string,
  { body = PROFILE_PICTURE, secret = false } = {}
) => {
  const response = await answered(
    handler,
    pictureRequest(user.cookie, wishPicturePath(wishId, secret), body),
    HTTP_OK
  );

  return decodePictureUrl(await response.json()).pictureUrl;
};

export const feedbackBody = (overrides: ApiBody = {}) =>
  ({
    context: {
      browser: "Firefox 133",
      device: "phone",
      display: "pwa",
      locale: "fr",
      os: "Android 15",
      route: "/wishlists/$id",
      version: "1.4.0",
    },
    kind: "bug",
    text: "The Wish list does not scroll on my phone.",
    ...overrides,
  }) satisfies ApiBody;

/** Sends `feedbackBody()` as `user`, `count` times one after the other: the statuses. */
export const sendFeedbackTimes = async (
  handler: Handler,
  user: Pick<TestUser, "cookie">,
  count: number
): Promise<readonly number[]> => {
  if (count === 0) {
    return [];
  }

  const { status } = await handler(
    apiRequest("POST", "/feedback", user.cookie, feedbackBody())
  );

  return [status, ...(await sendFeedbackTimes(handler, user, count - 1))];
};

const decodeFriendWishlists = Schema.decodeUnknownSync(
  Schema.toCodecJson(FriendWishlistList)
);

const decodeOpenedFriendWishlist = Schema.decodeUnknownSync(
  Schema.toCodecJson(OpenedFriendWishlist)
);

/**
 * The Reservation of `wishId` as `viewer`, a Friend of the User `handle`,
 * sees it among that User's Wishlists: `undefined` when no Wishlist they see
 * holds the Wish.
 */
export const reservationSeenBy = async (
  handler: Handler,
  viewer: Pick<TestUser, "cookie">,
  handle: string,
  wishId: string
) => {
  const list = await answered(
    handler,
    apiRequest("GET", `/friends/${handle}/wishlists`, viewer.cookie),
    HTTP_OK
  );

  const { wishlists } = decodeFriendWishlists(await list.json());

  const opened = await Promise.all(
    wishlists.map(async ({ id }) => {
      const response = await answered(
        handler,
        apiRequest("GET", `/friends/${handle}/wishlists/${id}`, viewer.cookie),
        HTTP_OK
      );

      return decodeOpenedFriendWishlist(await response.json());
    })
  );

  return opened
    .flatMap(({ wishlist }) => wishlist.wishes)
    .find(({ id }) => id === wishId)?.reservation;
};

/** Who a request comes from: a User, or nobody (no Session). */
type As = Pick<TestUser, "cookie"> | undefined;

export const callAs = async (
  handler: Handler,
  user: As,
  method: string,
  path: string,
  body?: ApiBody
) => await handler(apiRequest(method, path, user?.cookie, body));

/** The status of a response, given or still pending. */
export const statusOf = async (response: Response | Promise<Response>) => {
  const { status } = await response;

  return status;
};

const decodeTagged = Schema.decodeUnknownSync(
  Schema.Struct({ _tag: Schema.String })
);

/** The `_tag` of the error a response answers, given or still pending. */
export const tagOf = async (response: Response | Promise<Response>) => {
  const answer = await response;

  return decodeTagged(await answer.json())._tag;
};

/** What a refused request answers: its status and the `_tag` of its error. */
export const refusalOf = async (response: Response | Promise<Response>) => ({
  status: await statusOf(response),
  tag: await tagOf(response),
});

/** The statuses of requests sent together, in ascending order. */
export const racedStatuses = async (...responses: Promise<Response>[]) => {
  const statuses = await Promise.all(responses.map(statusOf));

  return statuses.toSorted((left, right) => left - right);
};

/** The JSON body of `response`, decoded with `schema`, once it answers `status`. */
export const bodyOf = async <
  S extends Schema.Top & { readonly DecodingServices: never },
>(
  schema: S,
  response: Response | Promise<Response>,
  status = HTTP_OK
) => {
  const answer = await response;

  if (answer.status !== status) {
    throw new Error(`answered ${answer.status}, not ${status}`);
  }

  return Schema.decodeUnknownSync(Schema.toCodecJson(schema))(
    await answer.json()
  );
};

let nextUser = 0;

/** Signs up a User of `prefix` and a number no other User of the file has. */
export const signUpNext = async (
  handler: Handler,
  prefix: string,
  displayName?: string
) => {
  nextUser += 1;

  return await signUpUser(handler, `${prefix}_${nextUser}`, displayName);
};

/** A Wishlist of `owner`: Birthday in euros, unless `body` says otherwise. */
export const createWishlist = async (
  handler: Handler,
  owner: Pick<TestUser, "cookie">,
  body: ApiBody = {}
) =>
  await bodyOf(
    Wishlist,
    callAs(handler, owner, "POST", "/wishlists", {
      currency: "EUR",
      name: "Birthday",
      ...body,
    }),
    HTTP_CREATED
  );

/** A Wish of `owner` on `wishlistId`, with no link, image, note or price unless `body` gives them. */
export const addWish = async (
  handler: Handler,
  owner: Pick<TestUser, "cookie">,
  wishlistId: string,
  body: ApiBody = {}
) =>
  await bodyOf(
    OwnedWish,
    callAs(handler, owner, "POST", `/wishlists/${wishlistId}/wishes`, {
      note: null,
      price: null,
      title: "A wish",
      url: null,
      ...body,
    }),
    HTTP_CREATED
  );

export const createCircle = async (
  handler: Handler,
  owner: Pick<TestUser, "cookie">,
  name: string
) =>
  await bodyOf(
    Circle,
    callAs(handler, owner, "POST", "/circles", { name }),
    HTTP_CREATED
  );
