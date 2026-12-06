import {
  ConfigProvider,
  Context,
  Effect,
  Layer,
  ManagedRuntime,
  Option,
  Schema,
} from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import {
  HttpApi,
  HttpApiBuilder,
  HttpApiEndpoint,
  HttpApiGroup,
} from "effect/http-api";
import { SqlClient } from "effect/sql";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { Api } from "@zenvie/contracts/api";
import { Authenticated } from "@zenvie/contracts/auth/authenticated";
import { RequiredPermission } from "@zenvie/contracts/auth/permissions";
import { SignedUpUser } from "@zenvie/contracts/auth/sign-up";

import { AppLayer } from "#/app.ts";
import {
  AuthenticatedLive,
  seedDevUsers,
  withAuth,
} from "#/modules/auth/index.ts";
import {
  browserHeaders,
  cookiesOf,
  lazyWebHandler,
  SeededDatabase,
  signInRequest as signIn,
  signUpRequest as signUp,
  TEST_APP_URL,
  testApp,
  TestDatabase,
  TestEmails,
  TestEnv,
} from "#/modules/testing/index.ts";

const decodeUser = Schema.decodeUnknownSync(Schema.toCodecJson(SignedUpUser));

const PASSWORD = "correct horse battery";

const getSession = (cookie: string): Request =>
  new Request(`${TEST_APP_URL}/api/auth/getSession`, {
    body: JSON.stringify({}),
    headers: { ...browserHeaders, cookie },
    method: "POST",
  });

const signOut = (cookie: string): Request =>
  new Request(`${TEST_APP_URL}/api/auth/signOut`, {
    body: JSON.stringify({}),
    headers: { ...browserHeaders, cookie },
    method: "POST",
  });

const myWishlists = (cookie: string): Request =>
  new Request(`${TEST_APP_URL}/api/wishlists`, { headers: { cookie } });

const me = (cookie?: string): Request =>
  new Request(`${TEST_APP_URL}/api/me`, {
    headers: cookie === undefined ? {} : { cookie },
  });

const signUpHandler = testApp();

describe("/api/auth/sign-up", () => {
  it("creates the User and signs them in", async () => {
    const response = await signUpHandler(
      signUp({
        displayName: "  Ada Lovelace ",
        email: "ada@example.com",
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(201);
    const user = decodeUser(await response.json());
    expect(user.displayName).toBe("Ada Lovelace");

    const session = await signUpHandler(getSession(cookiesOf(response)));

    expect(session.status).toBe(200);
    await expect(session.json()).resolves.toMatchObject({
      _tag: "Success",
      value: { claims: { displayName: "Ada Lovelace" }, subjectId: user.id },
    });
  });

  it("sets a Session cookie without Secure on loopback HTTP", async () => {
    const response = await signUpHandler(
      signUp({
        displayName: "Lin",
        email: "lin@example.com",
        password: PASSWORD,
      })
    );

    const [cookie] = response.headers.getSetCookie();
    expect(cookie).toContain("HttpOnly");
    expect(cookie).not.toContain("Secure");
  });

  it("stores the email trimmed and lowercased", async () => {
    const response = await signUpHandler(
      signUp({
        displayName: "Grace",
        email: "  Grace.Hopper@Example.COM ",
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(201);
    expect(decodeUser(await response.json()).email).toBe(
      "grace.hopper@example.com"
    );
  });
});

describe("/api/auth/sign-up, an email taken or racing", () => {
  it("refuses an email already used, whatever its letter case", async () => {
    await signUpHandler(
      signUp({
        displayName: "Alan",
        email: "alan@example.com",
        password: PASSWORD,
      })
    );

    const response = await signUpHandler(
      signUp({
        displayName: "Not Alan",
        email: "ALAN@example.com",
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      _tag: "EmailAlreadyUsed",
    });
    expect(response.headers.getSetCookie()).toStrictEqual([]);
  });

  it("refuses the second of two Sign-ups racing for one email", async () => {
    const responses = await Promise.all([
      signUpHandler(
        signUp({
          displayName: "Mae",
          email: "mae@example.com",
          password: PASSWORD,
        })
      ),
      signUpHandler(
        signUp({
          displayName: "Not Mae",
          email: "MAE@example.com",
          password: PASSWORD,
        })
      ),
    ]);

    expect(
      responses
        .map(({ status }) => status)
        .toSorted((left, right) => left - right)
    ).toStrictEqual([201, 409]);
  });
});

describe("/api/auth/sign-up, the password", () => {
  it.each([
    ["under 12 characters", "elevenchars"],
    // 6 characters, 12 UTF-16 units: counted in characters.
    ["of 6 emoji, 12 UTF-16 units", "😀".repeat(6)],
    ["over 1024 characters", "a".repeat(1025)],
    ["with a lone surrogate", `\uD800${PASSWORD}`],
  ])("refuses a password %s", async (_case, password) => {
    const response = await signUpHandler(
      signUp({ displayName: "Odd", email: "pw@example.com", password })
    );

    expect(response.status).toBe(400);
    expect(response.headers.getSetCookie()).toStrictEqual([]);
  });
});

describe("/api/auth/sign-up, the display name and email", () => {
  it("counts the display name in characters", async () => {
    // 26 characters, 52 UTF-16 units.
    const response = await signUpHandler(
      signUp({
        displayName: "😀".repeat(26),
        email: "smiles@example.com",
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(201);
  });

  it.each([
    ["without an @", "nope"],
    ["without a dot in its domain", "a@b"],
    ["outside ASCII", "é@x.com"],
    [
      "over 256 characters",
      `${"a".repeat(64)}@${"b".repeat(60)}.${"c".repeat(60)}.${"d".repeat(60)}.${"e".repeat(60)}.com`,
    ],
  ])("refuses an email %s", async (_case, email) => {
    const response = await signUpHandler(
      signUp({ displayName: "Odd", email, password: PASSWORD })
    );

    expect(response.status).toBe(400);
  });
});

describe("/api/auth/sign-up, the Handle", () => {
  it("stores the Handle trimmed and lowercased", async () => {
    const response = await signUpHandler(
      signUp({
        displayName: "Katherine",
        email: "katherine@example.com",
        handle: "  Kat_Johnson ",
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(201);
    expect(decodeUser(await response.json()).handle).toBe("kat_johnson");
  });

  it("refuses a Handle already used, whatever its letter case", async () => {
    await signUpHandler(
      signUp({
        displayName: "Hedy",
        email: "hedy@example.com",
        handle: "hedy",
        password: PASSWORD,
      })
    );

    const response = await signUpHandler(
      signUp({
        displayName: "Not Hedy",
        email: "not.hedy@example.com",
        handle: "HEDY",
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      _tag: "HandleAlreadyUsed",
    });
    expect(response.headers.getSetCookie()).toStrictEqual([]);
  });
});

const RESERVED_HANDLES = [
  "admin",
  "administrator",
  "zenvie",
  "support",
  "help",
  "official",
  "team",
  "system",
  "root",
  "moderator",
  "circles",
];

describe("/api/auth/sign-up, a reserved Handle", () => {
  // Before the list below signs anyone up, so no User holds `admin` yet.
  it("refuses a reserved Handle in any letter case, with spaces around it", async () => {
    const response = await signUpHandler(
      signUp({
        displayName: "Shouting",
        email: "shouting@example.com",
        handle: "  ADMIN ",
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      _tag: "HandleAlreadyUsed",
    });
  });

  it.each(RESERVED_HANDLES)(
    "refuses %s as a Handle already used",
    async (handle) => {
      const email = `reserved.${handle}@example.com`;

      const response = await signUpHandler(
        signUp({ displayName: "Reserved", email, handle, password: PASSWORD })
      );

      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toMatchObject({
        _tag: "HandleAlreadyUsed",
      });
      expect(response.headers.getSetCookie()).toStrictEqual([]);

      // No User was created: the email is still free.
      const retry = await signUpHandler(
        signUp({
          displayName: "Reserved",
          email,
          handle: `not_${handle}`.slice(0, 20),
          password: PASSWORD,
        })
      );

      expect(retry.status).toBe(201);
    }
  );

  it("accepts a Handle near a reserved one", async () => {
    const response = await signUpHandler(
      signUp({
        displayName: "Admins",
        email: "admins@example.com",
        handle: "admins",
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(201);
  });
});

describe("/api/auth/sign-up, a Handle racing", () => {
  it("refuses the second of two Sign-ups racing for one Handle", async () => {
    const responses = await Promise.all([
      signUpHandler(
        signUp({
          displayName: "Joan",
          email: "joan@example.com",
          handle: "joan",
          password: PASSWORD,
        })
      ),
      signUpHandler(
        signUp({
          displayName: "Not Joan",
          email: "not.joan@example.com",
          handle: "Joan",
          password: PASSWORD,
        })
      ),
    ]);

    expect(
      responses
        .map(({ status }) => status)
        .toSorted((left, right) => left - right)
    ).toStrictEqual([201, 409]);
  });

  it.each([
    ["empty", ""],
    ["under 3 characters", "ab"],
    ["over 20 characters", "a".repeat(21)],
    ["starting with a digit", "1ada"],
    ["starting with an underscore", "_ada"],
    ["with a dot", "ada.l"],
    ["with an @", "@ada"],
    ["outside ASCII", "adé"],
  ])("refuses a Handle %s", async (_case, handle) => {
    const response = await signUpHandler(
      signUp({
        displayName: "Odd",
        email: `odd.${handle.length}@example.com`,
        handle,
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(400);
  });
});

describe("/api/auth/sign-up on HTTPS", () => {
  const origin = "https://wishlist.example";

  const handler = testApp(TestDatabase, {
    env: ConfigProvider.layer(
      ConfigProvider.fromEnvRecord({ APP_URL: origin })
    ),
  });

  it("sets a Secure Session cookie", async () => {
    const response = await handler(
      new Request(`${origin}/api/auth/sign-up`, {
        body: JSON.stringify({
          displayName: "Kay",
          email: "kay@example.com",
          handle: "kay",
          password: PASSWORD,
        }),
        headers: { ...browserHeaders, origin },
        method: "POST",
      })
    );

    expect(response.status).toBe(201);
    const [cookie] = response.headers.getSetCookie();
    expect(cookie).toContain("Secure");
  });
});

const signInHandler = testApp();

const signedUpForSignIn = async (email: string): Promise<SignedUpUser> => {
  const response = await signInHandler(
    signUp({ displayName: "Ada", email, password: PASSWORD })
  );

  return decodeUser(await response.json());
};

describe("/api/auth/signIn", () => {
  it("signs the User in, with a Session readable afterwards", async () => {
    const user = await signedUpForSignIn("ada@example.com");

    const response = await signInHandler(
      signIn({ email: "ada@example.com", password: PASSWORD })
    );

    expect(response.status).toBe(200);
    const session = await signInHandler(getSession(cookiesOf(response)));
    await expect(session.json()).resolves.toMatchObject({
      _tag: "Success",
      value: { claims: { displayName: "Ada" }, subjectId: user.id },
    });
  });

  it("finds the User whatever the letter case of the email", async () => {
    await signedUpForSignIn("grace@example.com");

    const response = await signInHandler(
      signIn({ email: "  Grace@EXAMPLE.com ", password: PASSWORD })
    );

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).not.toStrictEqual([]);
  });

  it.each([
    [
      "a wrong password",
      "alan@example.com",
      "alan@example.com",
      "not the password",
    ],
    ["an unknown email", "mae@example.com", "nobody@example.com", PASSWORD],
  ])(
    "refuses %s with PasswordRejected, without a Session",
    async (_case, registered, email, password) => {
      await signedUpForSignIn(registered);

      const response = await signInHandler(signIn({ email, password }));

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({
        _tag: "Failure",
        error: { _tag: "PasswordRejected" },
      });
      expect(response.headers.getSetCookie()).toStrictEqual([]);
    }
  );
});

const signInByLogin = (body: {
  readonly login: string;
  readonly password: string;
}): Request =>
  new Request(`${TEST_APP_URL}/api/auth/sign-in`, {
    body: JSON.stringify(body),
    headers: browserHeaders,
    method: "POST",
  });

const loginHandler = testApp();

const signedUpByHandle = async (
  email: string,
  handle: string
): Promise<SignedUpUser> => {
  const response = await loginHandler(
    signUp({ displayName: "Ada", email, handle, password: PASSWORD })
  );

  return decodeUser(await response.json());
};

describe("/api/auth/sign-in", () => {
  it.each([
    ["its email", "ada@example.com", "  Ada@EXAMPLE.com "],
    ["its Handle", "bea@example.com", " Bea "],
    ["its Handle with its @", "cyd@example.com", "@cyd"],
  ])(
    "signs the User in by %s, with a Session readable afterwards",
    async (_case, email, login) => {
      const handle = email.split("@")[0] ?? "";
      const user = await signedUpByHandle(email, handle);

      const response = await loginHandler(
        signInByLogin({ login, password: PASSWORD })
      );

      expect(response.status).toBe(204);
      const session = await loginHandler(getSession(cookiesOf(response)));
      await expect(session.json()).resolves.toMatchObject({
        _tag: "Success",
        value: { subjectId: user.id },
      });
    }
  );

  it.each([
    ["a wrong password by email", "dee@example.com", "not the password"],
    ["a wrong password by Handle", "dee", "not the password"],
    ["an unknown email", "nobody@example.com", PASSWORD],
    ["an unknown Handle", "nobody", PASSWORD],
  ])(
    "refuses %s with 401 SignInRefused, without a Session",
    async (_case, login, password) => {
      await loginHandler(
        signUp({
          displayName: "Dee",
          email: "dee@example.com",
          handle: "dee",
          password: PASSWORD,
        })
      );

      const response = await loginHandler(signInByLogin({ login, password }));

      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toStrictEqual({
        _tag: "SignInRefused",
      });
      expect(response.headers.getSetCookie()).toStrictEqual([]);
    }
  );
});

describe("/api/auth/sign-in, without a login", () => {
  it("answers 400 without a login", async () => {
    const response = await loginHandler(
      signInByLogin({ login: "  ", password: PASSWORD })
    );

    expect(response.status).toBe(400);
  });
});

const signOutHandler = testApp();

const signedIn = async (email: string): Promise<string> => {
  const response = await signOutHandler(signIn({ email, password: PASSWORD }));

  return cookiesOf(response);
};

describe("/api/auth/signOut", () => {
  it("ends the Session, so its cookie is anonymous afterwards", async () => {
    const signedUp = await signOutHandler(
      signUp({
        displayName: "Ada",
        email: "ada@example.com",
        password: PASSWORD,
      })
    );

    const session = cookiesOf(signedUp);

    const response = await signOutHandler(signOut(session));

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie().join("; ")).toContain("Max-Age=0");

    const listed = await signOutHandler(myWishlists(session));

    expect(listed.status).toBe(401);
    await expect(listed.json()).resolves.toStrictEqual({ _tag: "SignedOut" });

    const user = await signOutHandler(me(session));

    expect(user.status).toBe(401);
  });
});

describe("/api/auth/signOut, another device", () => {
  it("leaves the User's Session on another device active", async () => {
    await signOutHandler(
      signUp({
        displayName: "Grace",
        email: "grace@example.com",
        password: PASSWORD,
      })
    );

    const laptop = await signedIn("grace@example.com");
    const phone = await signedIn("grace@example.com");

    await signOutHandler(signOut(laptop));

    const onLaptop = await signOutHandler(me(laptop));
    const listedOnPhone = await signOutHandler(myWishlists(phone));
    const onPhone = await signOutHandler(me(phone));

    expect(onLaptop.status).toBe(401);
    expect(listedOnPhone.status).toBe(200);
    expect(onPhone.status).toBe(200);
    await expect(onPhone.json()).resolves.toMatchObject({
      displayName: "Grace",
    });
  });
});

const devSignIn = (email: string): Request =>
  new Request(`${TEST_APP_URL}/api/auth/dev-sign-in`, {
    body: JSON.stringify({ email }),
    headers: browserHeaders,
    method: "POST",
  });

describe("pnpm db:seed", () => {
  const handler = testApp(SeededDatabase);

  it.each([
    ["user@zenvie.dev", null],
    ["friend@zenvie.dev", null],
    ["admin@zenvie.dev", "admin"],
  ])(
    "creates %s, with the Role %s, who signs in with the dev password",
    async (email, role) => {
      const response = await handler(signIn({ email }));

      expect(response.status).toBe(200);
      const user = await handler(me(cookiesOf(response)));
      await expect(user.json()).resolves.toMatchObject({ role });
    }
  );
});

describe("/api/auth/dev-sign-in in development", () => {
  const handler = testApp(SeededDatabase, {
    env: ConfigProvider.layer(
      ConfigProvider.fromEnvRecord({
        APP_URL: TEST_APP_URL,
        NODE_ENV: "development",
      })
    ),
  });

  it("signs in as a seeded User by email", async () => {
    const response = await handler(devSignIn("USER@zenvie.dev"));

    expect(response.status).toBe(204);
    const session = await handler(getSession(cookiesOf(response)));
    await expect(session.json()).resolves.toMatchObject({
      _tag: "Success",
      value: { claims: { displayName: "User" } },
    });
  });

  it("refuses an email no seeded User has", async () => {
    const response = await handler(devSignIn("nobody@zenvie.dev"));

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      _tag: "DevSignInUnavailable",
    });
    expect(response.headers.getSetCookie()).toStrictEqual([]);
  });

  it("refuses a User who signed up with another password", async () => {
    await handler(
      signUp({
        displayName: "Real",
        email: "real@example.com",
        password: PASSWORD,
      })
    );

    const response = await handler(devSignIn("real@example.com"));

    expect(response.status).toBe(404);
  });
});

describe("/api/auth/dev-sign-in outside development", () => {
  const handler = testApp(SeededDatabase);

  it("refuses even a seeded User", async () => {
    const response = await handler(devSignIn("user@zenvie.dev"));

    expect(response.status).toBe(404);
    expect(response.headers.getSetCookie()).toStrictEqual([]);
  });
});

describe("pnpm db:seed run twice", () => {
  const SeededTwice = Layer.effectDiscard(seedDevUsers).pipe(
    Layer.provideMerge(SeededDatabase)
  );

  const handler = testApp(SeededTwice);

  it("keeps the Admin an Admin", async () => {
    const response = await handler(signIn({ email: "admin@zenvie.dev" }));

    expect(response.status).toBe(200);
    const user = await handler(me(cookiesOf(response)));
    await expect(user.json()).resolves.toMatchObject({ role: "admin" });
  });
});

describe("Permissions", () => {
  it("every endpoint behind Authenticated declares one", () => {
    const undeclared: string[] = [];

    HttpApi.reflect(Api, {
      onEndpoint: ({ endpoint, group }) => {
        const permission = Context.getOption(
          endpoint.annotations,
          RequiredPermission
        );

        if (
          endpoint.middlewares.has(Authenticated) &&
          Option.isNone(permission)
        ) {
          undeclared.push(`${group.identifier}.${endpoint.identifier}`);
        }
      },
      onGroup: () => {},
    });

    expect(undeclared).toStrictEqual([]);
  });
});

/**
 * A test-only endpoint behind `Authenticated` that requires `users:list`, a
 * Permission only the Admin Role grants.
 */
class AdminOnlyApi extends HttpApi.make("adminOnly").add(
  HttpApiGroup.make("adminOnly")
    .add(
      HttpApiEndpoint.get("users", "/api/test/users").annotate(
        RequiredPermission,
        "users:list"
      )
    )
    .middleware(Authenticated)
) {}

const AdminOnlyRoutes = HttpApiBuilder.layer(AdminOnlyApi).pipe(
  Layer.provide(
    HttpApiBuilder.group(AdminOnlyApi, "adminOnly", (handlers) =>
      handlers.handle("users", () => Effect.void)
    )
  ),
  Layer.provide(AuthenticatedLive),
  withAuth,
  Layer.provide(HttpServer.layerServices)
);

const adminOnly = (cookie?: string): Request =>
  new Request(`${TEST_APP_URL}/api/test/users`, {
    headers: cookie === undefined ? {} : { cookie },
  });

/**
 * A handler serving `routes` on `Database`, and a runtime on that same
 * database (one memo map), both disposed after the block.
 */
const withDatabase = (
  routes: typeof AppLayer,
  Database: typeof TestDatabase
) => {
  const memoMap = Layer.makeMemoMapUnsafe();

  const { handler, dispose } = lazyWebHandler(() =>
    HttpRouter.toWebHandler(
      routes.pipe(Layer.provide([Database, TestEnv, TestEmails])),
      {
        disableLogger: true,
        memoMap,
      }
    )
  );

  const database = ManagedRuntime.make(Database, { memoMap });

  afterAll(async () => {
    await dispose();
    await database.dispose();
  });

  return { database, handler };
};

describe("an endpoint whose Permission only an Admin holds", () => {
  const { database, handler } = withDatabase(
    Layer.mergeAll(AppLayer, AdminOnlyRoutes),
    SeededDatabase
  );

  const signedInAs = async (email: string): Promise<string> =>
    cookiesOf(await handler(signIn({ email })));

  it("lets an Admin through", async () => {
    const response = await handler(
      adminOnly(await signedInAs("admin@zenvie.dev"))
    );

    expect(response.status).toBe(204);
  });

  it("answers 403 Forbidden to a User without a Role", async () => {
    const response = await handler(
      adminOnly(await signedInAs("user@zenvie.dev"))
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "Forbidden",
    });
  });

  it("answers 401 SignedOut to a visitor", async () => {
    const response = await handler(adminOnly());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "SignedOut",
    });
  });

  it("refuses an Admin's next request once their Role is removed", async () => {
    const session = await signedInAs("admin@zenvie.dev");

    const before = await handler(adminOnly(session));

    expect(before.status).toBe(204);

    await database.runPromise(
      Effect.gen(function* demote() {
        const sql = yield* SqlClient.SqlClient;

        yield* sql`UPDATE users SET role = NULL WHERE email = 'admin@zenvie.dev'`;
      })
    );

    const response = await handler(adminOnly(session));

    expect(response.status).toBe(403);
    const user = await handler(me(session));
    await expect(user.json()).resolves.toMatchObject({ role: null });
  });
});

describe("a password a User signs up with", () => {
  const { database, handler } = withDatabase(AppLayer, TestDatabase);

  // The tests hash at the production cost: they run `AuthLive`, as the host
  // does. OWASP's Argon2id minimum: 19 MiB, 2 passes, 1 lane.
  it("is hashed with Argon2id at the production cost", async () => {
    const response = await handler(
      signUp({
        displayName: "Hash",
        email: "hash@example.com",
        password: PASSWORD,
      })
    );

    expect(response.status).toBe(201);

    const verifiers = await database.runPromise(
      Effect.gen(function* verifiers() {
        const sql = yield* SqlClient.SqlClient;

        return yield* sql<{ readonly verifier: string }>`
          SELECT verifier FROM auth_passwords`;
      })
    );

    expect(verifiers.map(({ verifier }) => verifier)).toStrictEqual([
      expect.stringMatching(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/u),
    ]);
  });
});
