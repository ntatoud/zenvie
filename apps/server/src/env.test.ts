import { assert, describe, it } from "@effect/vitest";
import { ConfigProvider, Effect, Option, Redacted } from "effect";

import { databaseUrlIn, devToolsIn, githubAppIn, r2In, smtpIn } from "#/env.ts";

const databaseUrlFrom = (
  previewDatabaseUrl: string | undefined,
  env: Record<string, string>
) =>
  databaseUrlIn(previewDatabaseUrl).pipe(
    Effect.map(Redacted.value),
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(env)))
  );

describe("the database URL", () => {
  it.effect("is DATABASE_URL", () =>
    Effect.gen(function* takesDatabaseUrl() {
      const url = yield* databaseUrlFrom(undefined, {
        DATABASE_URL: "postgres://own",
      });

      assert.strictEqual(url, "postgres://own");
    })
  );

  it.effect("is the baked branch in a Deploy Preview, over DATABASE_URL", () =>
    Effect.gen(function* takesPreviewBranch() {
      const url = yield* databaseUrlFrom("postgres://preview", {
        DATABASE_URL: "postgres://production",
      });

      assert.strictEqual(url, "postgres://preview");
    })
  );

  it.effect("names DATABASE_URL when it is unset", () =>
    Effect.gen(function* namesDatabaseUrl() {
      const error = yield* Effect.flip(databaseUrlFrom(undefined, {}));

      assert.include(error.message, "DATABASE_URL");
    })
  );
});

const devToolsFrom = (
  netlifyContext: string | undefined,
  env: Record<string, string>
) =>
  devToolsIn(netlifyContext).pipe(
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(env)))
  );

describe("the dev tools", () => {
  it.effect("answer in development", () =>
    Effect.gen(function* inDevelopment() {
      assert.isTrue(
        yield* devToolsFrom(undefined, { NODE_ENV: "development" })
      );
      assert.isFalse(yield* devToolsFrom(undefined, {}));
    })
  );

  it.effect("answer in a Deploy Preview, not in production", () =>
    Effect.gen(function* inDeployPreview() {
      assert.isTrue(
        yield* devToolsFrom("deploy-preview", { NODE_ENV: "production" })
      );
      assert.isFalse(
        yield* devToolsFrom("production", { NODE_ENV: "production" })
      );
    })
  );
});

const githubAppFrom = (
  netlifyContext: string | undefined,
  env: Record<string, string>
) =>
  githubAppIn(netlifyContext).pipe(
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(env)))
  );

const GITHUB_APP_SECRETS = {
  GITHUB_APP_ID: "12",
  GITHUB_APP_INSTALLATION_ID: "34",
  GITHUB_APP_PRIVATE_KEY: Buffer.from("-----BEGIN PRIVATE KEY-----").toString(
    "base64"
  ),
};

describe("the GitHub App", () => {
  it.effect("is read in production, its private key decoded", () =>
    Effect.gen(function* inProduction() {
      const app = Option.getOrThrow(
        yield* githubAppFrom("production", GITHUB_APP_SECRETS)
      );

      assert.deepStrictEqual(
        [app.appId, app.installationId, Redacted.value(app.privateKey)],
        ["12", "34", "-----BEGIN PRIVATE KEY-----"]
      );
    })
  );

  it.effect("is none in a Deploy Preview or locally, even with secrets", () =>
    Effect.gen(function* elsewhere() {
      assert.isTrue(
        Option.isNone(
          yield* githubAppFrom("deploy-preview", GITHUB_APP_SECRETS)
        )
      );
      assert.isTrue(
        Option.isNone(yield* githubAppFrom(undefined, GITHUB_APP_SECRETS))
      );
    })
  );

  it.effect("names a secret production lacks", () =>
    Effect.gen(function* namesSecret() {
      const error = yield* Effect.flip(githubAppFrom("production", {}));

      assert.include(error.message, "GITHUB_APP_ID");
    })
  );
});

const smtpFrom = (
  netlifyContext: string | undefined,
  env: Record<string, string>
) =>
  smtpIn(netlifyContext).pipe(
    Effect.map(
      Option.map(({ from, url }) => ({ from, url: Redacted.value(url) }))
    ),
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(env)))
  );

const SMTP = {
  EMAIL_FROM: "Zenvie <noreply@zenvie.example>",
  SMTP_URL: "smtps://user:secret@smtp.example:465",
};

describe("the SMTP server", () => {
  it.effect("is read in production", () =>
    Effect.gen(function* inProduction() {
      assert.deepStrictEqual(
        Option.getOrThrow(yield* smtpFrom("production", SMTP)),
        { from: SMTP.EMAIL_FROM, url: SMTP.SMTP_URL }
      );
    })
  );

  it.effect("names a variable production lacks", () =>
    Effect.gen(function* namesVariable() {
      const withoutUrl = yield* Effect.flip(
        smtpFrom("production", { EMAIL_FROM: SMTP.EMAIL_FROM })
      );

      const withoutFrom = yield* Effect.flip(
        smtpFrom("production", { SMTP_URL: SMTP.SMTP_URL })
      );

      assert.include(withoutUrl.message, "SMTP_URL");
      assert.include(withoutFrom.message, "EMAIL_FROM");
    })
  );

  it.effect("is Mailpit locally, unless set", () =>
    Effect.gen(function* locally() {
      assert.deepStrictEqual(
        Option.getOrThrow(yield* smtpFrom(undefined, {})),
        {
          from: "Zenvie <noreply@zenvie.localhost>",
          url: "smtp://127.0.0.1:1025",
        }
      );
      assert.deepStrictEqual(
        Option.getOrThrow(yield* smtpFrom(undefined, SMTP)),
        { from: SMTP.EMAIL_FROM, url: SMTP.SMTP_URL }
      );
    })
  );

  it.effect("is none in a Deploy Preview, even with the variables", () =>
    Effect.gen(function* inDeployPreview() {
      assert.isTrue(Option.isNone(yield* smtpFrom("deploy-preview", {})));
      assert.isTrue(Option.isNone(yield* smtpFrom("deploy-preview", SMTP)));
    })
  );
});

const R2_SECRETS = {
  R2_ACCESS_KEY_ID: "key-id",
  R2_BUCKET: "zenvie",
  R2_ENDPOINT: "https://account.eu.r2.cloudflarestorage.com",
  R2_PUBLIC_URL: "https://pub-zenvie.r2.dev",
  R2_SECRET_ACCESS_KEY: "secret",
};

const r2From = (
  netlifyContext: string | undefined,
  env: Record<string, string>
) =>
  r2In(netlifyContext).pipe(
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(env)))
  );

describe("the R2 bucket", () => {
  it.effect("is read in production, its endpoint the EU one", () =>
    Effect.gen(function* inProduction() {
      const r2 = Option.getOrThrow(yield* r2From("production", R2_SECRETS));

      assert.deepStrictEqual(
        [r2.bucket, r2.endpoint.host, r2.publicUrl.host],
        ["zenvie", "account.eu.r2.cloudflarestorage.com", "pub-zenvie.r2.dev"]
      );
    })
  );

  it.effect("is none outside production, so the store is a placeholder", () =>
    Effect.gen(function* elsewhere() {
      for (const context of ["deploy-preview", undefined]) {
        assert.isTrue(Option.isNone(yield* r2From(context, R2_SECRETS)));
      }
    })
  );

  it.effect("names a key production lacks", () =>
    Effect.gen(function* namesKey() {
      const error = yield* Effect.flip(
        r2From("production", { ...R2_SECRETS, R2_PUBLIC_URL: "" })
      );

      assert.include(error.message, "R2_PUBLIC_URL");
    })
  );
});
