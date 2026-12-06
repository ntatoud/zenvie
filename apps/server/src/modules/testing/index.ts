import { openAsBlob } from "node:fs";

import { PgliteClient } from "@effect/sql-pglite";
import { ConfigProvider, Effect, Layer, Schema } from "effect";
import { HttpRouter } from "effect/http";
import type { SqlClient } from "effect/sql";
import { afterAll, inject } from "vite-plus/test";

import { DEV_USER_PASSWORD } from "@zenvie/contracts/auth/dev-sign-in";
import { Circle } from "@zenvie/contracts/circles/circle";
import { InviteLink } from "@zenvie/contracts/friends/friend";
import { HTTP_CREATED } from "@zenvie/contracts/http-status";
import { ProfilePictureHash } from "@zenvie/contracts/profile-pictures/profile-picture";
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
import type { Templates } from "#/modules/testing/templates.ts";
import { lazyWebHandler } from "#/web-handler.ts";

// Tests that build the handler by hand (a lazy build, a failing one).
export { lazyWebHandler } from "#/web-handler.ts";

// Race tests: a database of their own on a real Postgres.
export {
  hasRacePostgres,
  makeRaceDatabase,
} from "#/modules/testing/postgres.ts";

/**
 * Loads a copy of the PGlite data directory `global-setup.ts` saved once for
 * the run, so no suite pays for `initdb`, the migrations or the dev Users'
 * password hashes, and none sees another's rows.
 */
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

/** The origin `TestEnv` serves the app on. */
export const TEST_APP_URL = "http://localhost:3000";

/** The server `Env` of the tests: the app on loopback HTTP. */
export const TestEnv = ConfigProvider.layer(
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

/** `Emails` for a test that reads none of them: each one is dropped. */
export const TestEmails = recordedEmails().layer;

/** `Emails` refusing each email, as an SMTP server that is down would. */
export const FailingEmails = Layer.succeed(Emails, {
  send: () =>
    Effect.fail(new EmailNotSent({ cause: new Error("SMTP is down") })),
});

/**
 * The app as the host builds it (`src/handler.ts`) on `database`, disposed
 * after the file's tests: its request handler. Lazy, so the database boots on
 * the first request, not when the describe block is collected.
 */
export const testApp = <E = never>(
  database: Layer.Layer<SqlClient.SqlClient, E> = TestDatabase,
  {
    emails = TestEmails,
    env = TestEnv,
    memoMap,
  }: {
    readonly emails?: typeof TestEmails;
    readonly env?: typeof TestEnv;
    readonly memoMap?: Layer.MemoMap;
  } = {}
) => {
  const { handler, dispose } = lazyWebHandler(() =>
    HttpRouter.toWebHandler(
      AppLayer.pipe(Layer.provide([database, env, emails])),
      { disableLogger: true, memoMap }
    )
  );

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

/** A JSON body the tests send. */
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
): Request => {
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
}): Request => {
  handles += 1;

  return new Request(`${TEST_APP_URL}/api/auth/sign-up`, {
    body: JSON.stringify({ handle: `user_${handles}`, ...body }),
    headers: browserHeaders,
    method: "POST",
  });
};

/** The `name=value` pairs of the response's cookies, as a browser sends them back. */
export const cookiesOf = (response: Response): string =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

/** A Sign-in request to yielded's endpoint, by email; a dev User's password by default. */
export const signInRequest = (body: {
  readonly email: string;
  readonly password?: string;
}): Request =>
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

/** The password every User a test signs up with `signUpUser` holds. */
export const TEST_PASSWORD = "correct horse battery";

/** A User a test signed up, with their Session cookie. */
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

/** The response to `request`, or a throw when it answers another status. */
const answered = async (handler: Handler, request: Request, status: number) => {
  const response = await handler(request);

  if (response.status !== status) {
    throw new Error(
      `${request.method} ${request.url} answered ${response.status}, not ${status}`
    );
  }

  return response;
};

/** Signs up the User `handle`, named `displayName`, with `TEST_PASSWORD`. */
export const signUpUser = async (
  handler: Handler,
  handle: string,
  displayName = handle
): Promise<TestUser> => {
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

const decodePictureHash = Schema.decodeUnknownSync(ProfilePictureHash);

/** A PUT of `body` as the Profile picture, with the Session `cookie` when given. */
export const profilePictureRequest = (
  cookie: string | undefined,
  body: Uint8Array<ArrayBuffer>
): Request => {
  const headers = new Headers(browserHeaders);
  headers.set("content-type", "image/webp");

  if (cookie !== undefined) {
    headers.set("cookie", cookie);
  }

  return new Request(`${TEST_APP_URL}/api/me/picture`, {
    body,
    headers,
    method: "PUT",
  });
};

/** Gives `user` a Profile picture, `PROFILE_PICTURE` by default: its hash. */
export const setProfilePicture = async (
  handler: Handler,
  user: Pick<TestUser, "cookie">,
  body: Uint8Array<ArrayBuffer> = PROFILE_PICTURE
): Promise<string> => {
  const response = await answered(
    handler,
    profilePictureRequest(user.cookie, body),
    HTTP_OK
  );

  return decodePictureHash(await response.json()).pictureHash;
};

/** A Feedback, as the web app sends it, from a phone's installed app. */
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

  // One after the other: each send counts toward the limit before the next.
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

/** `method` on `path` as `user`, with `body` as JSON. */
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
): Promise<S["Type"]> => {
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
      imageUrl: null,
      note: null,
      price: null,
      title: "A wish",
      url: null,
      ...body,
    }),
    HTTP_CREATED
  );

/** A Circle of `owner` named `name`. */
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
