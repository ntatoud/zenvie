import { Config, Effect, Exit, Option, Redacted, Schema } from "effect";

const PositiveInt = Schema.Int.check(Schema.isGreaterThan(0));

declare global {
  /**
   * The URL of the Netlify deploy this bundle was built for, baked in by its
   * build (apps/web/vite.config.ts): a Netlify function sees no
   * DEPLOY_PRIME_URL, so a Deploy Preview could not otherwise tell its own
   * origin. Undefined in any other build, under Vitest and under plain Node.
   */
  var __NETLIFY_DEPLOY_URL__: string | undefined;
  /**
   * The Netlify deploy context this bundle was built for (`production`,
   * `deploy-preview`, ...), baked in the same way: a function sees no
   * CONTEXT. Undefined outside a Netlify build.
   */
  var __NETLIFY_CONTEXT__: string | undefined;
  /**
   * The URL of the Neon branch a Deploy Preview's build made for it, baked in
   * the same way (docs/adr/0007). Undefined in any other build.
   */
  var __NETLIFY_PREVIEW_DATABASE_URL__: string | undefined;
}

const netlifyDeployUrl = globalThis.__NETLIFY_DEPLOY_URL__;

/**
 * The origin the browser reaches the app on. yielded checks the Origin of auth
 * requests against it, and its cookies are Secure unless it is loopback HTTP.
 * On Netlify, APP_URL may stay unset: the deploy's own URL stands in.
 */
export const AppUrl =
  netlifyDeployUrl === undefined
    ? Config.URL("APP_URL")
    : Config.URL("APP_URL").pipe(Config.withDefault(new URL(netlifyDeployUrl)));

/**
 * The URL of the Postgres the server stores its data in: DATABASE_URL, or in a
 * Deploy Preview the branch its build baked in, which wins so that a
 * DATABASE_URL set for every context never points a preview at production.
 */
export const databaseUrlIn = (previewDatabaseUrl: string | undefined) =>
  previewDatabaseUrl === undefined
    ? Config.Redacted("DATABASE_URL")
    : Config.succeed(Redacted.make(previewDatabaseUrl));

/** The pool's size when DATABASE_MAX_CONNECTIONS is unset. */
const DEFAULT_DATABASE_MAX_CONNECTIONS = 10;

export const DatabaseEnv = Config.all({
  maxConnections: Config.schema(PositiveInt, "DATABASE_MAX_CONNECTIONS").pipe(
    Config.withDefault(DEFAULT_DATABASE_MAX_CONNECTIONS)
  ),
  url: databaseUrlIn(globalThis.__NETLIFY_PREVIEW_DATABASE_URL__),
});

/**
 * PREVIEW_DATABASE_URL alone, never DATABASE_URL, which may be production.
 */
export const PreviewBuildEnv = Config.all({
  context: Config.String("CONTEXT"),
  databaseUrl: Config.Redacted("PREVIEW_DATABASE_URL"),
});

/**
 * Whether the dev tools (Dev sign-in as a seeded User) answer, in a bundle
 * built for `netlifyContext`: in a Deploy Preview, whose database holds the
 * seed alone (ADR 0006), or when NODE_ENV is `development`, which `vp dev`
 * sets. Off when it is unset.
 */
export const devToolsIn = (netlifyContext: string | undefined) =>
  netlifyContext === "deploy-preview"
    ? Config.succeed(true)
    : Config.String("NODE_ENV").pipe(
        Config.map((nodeEnv) => nodeEnv === "development"),
        Config.withDefault(false)
      );

export const DevTools = devToolsIn(globalThis.__NETLIFY_CONTEXT__);

/** A Redacted base64 text, decoded. */
const fromBase64 = (encoded: Redacted.Redacted) =>
  Redacted.make(
    Buffer.from(Redacted.value(encoded), "base64").toString("utf-8")
  );

/**
 * The GitHub App that files Feedback as issues (`zenvie-feedback`): its id,
 * its installation on ntatoud/zenvie, and its private key, a PEM that
 * GITHUB_APP_PRIVATE_KEY holds base64 encoded.
 */
const GithubAppEnv = Config.all({
  appId: Config.String("GITHUB_APP_ID"),
  installationId: Config.String("GITHUB_APP_INSTALLATION_ID"),
  privateKey: Config.Redacted("GITHUB_APP_PRIVATE_KEY").pipe(
    Config.map(fromBase64)
  ),
});

export type GithubAppConfig = Config.Success<typeof GithubAppEnv>;

/**
 * The GitHub App, in a bundle built for `netlifyContext`: only production
 * files Feedback, and only it has the secrets. Elsewhere none, and Feedback
 * is only logged.
 */
export const githubAppIn = (netlifyContext: string | undefined) =>
  netlifyContext === "production"
    ? GithubAppEnv.pipe(Config.map(Option.some))
    : Config.succeed(Option.none<GithubAppConfig>());

export const GithubApp = githubAppIn(globalThis.__NETLIFY_CONTEXT__);

/** Mailpit, which `vpr services:up` runs next to Postgres. */
const LOCAL_SMTP_URL = "smtp://127.0.0.1:1025";

const LOCAL_EMAIL_FROM = "Zenvie <noreply@zenvie.localhost>";

const EmailFrom = Config.String("EMAIL_FROM");

const SmtpUrl = Config.Redacted("SMTP_URL");

/** The SMTP server the server sends emails through, and their sender. */
const SmtpEnv = Config.all({ from: EmailFrom, url: SmtpUrl });

/** `SmtpEnv`, each variable defaulting to Mailpit on its own. */
const LocalSmtpEnv = Config.all({
  from: EmailFrom.pipe(Config.withDefault(LOCAL_EMAIL_FROM)),
  url: SmtpUrl.pipe(Config.withDefault(Redacted.make(LOCAL_SMTP_URL))),
});

export type SmtpConfig = Config.Success<typeof SmtpEnv>;

/**
 * The SMTP server, in a bundle built for `netlifyContext`: production
 * requires SMTP_URL and EMAIL_FROM; outside Netlify they default to Mailpit.
 * Any other Netlify context, a Deploy Preview first, reads neither and has
 * none, so its emails are only logged and never reach a real address.
 */
export const smtpIn = (netlifyContext: string | undefined) => {
  if (netlifyContext !== undefined && netlifyContext !== "production") {
    return Config.succeed(Option.none<SmtpConfig>());
  }

  return (netlifyContext === "production" ? SmtpEnv : LocalSmtpEnv).pipe(
    Config.map(Option.some)
  );
};

export const Smtp = smtpIn(globalThis.__NETLIFY_CONTEXT__);

/**
 * Every environment variable the server reads, for `assertEnv` to check them
 * all at startup. Nothing else in the server reads the environment: code that
 * needs a value takes the part of it above that it needs.
 */
const Env = Config.all({
  appUrl: AppUrl,
  database: DatabaseEnv,
  devTools: DevTools,
  githubApp: GithubApp,
  smtp: Smtp,
});

/**
 * Reads `Env` from `process.env`, so a host fails at startup rather than on the
 * first request. Throws naming the first variable that is missing or invalid.
 */
export const assertEnv = (): void => {
  const exit = Effect.runSyncExit(Env);

  if (Exit.isSuccess(exit)) {
    return;
  }

  const [failure] = exit.cause.reasons;

  const detail =
    failure?._tag === "Fail" ? failure.error.cause.message : String(exit.cause);

  throw new Error(`Invalid server environment: ${detail}`);
};
