import { sign } from "node:crypto";

import { Clock, Duration, Effect, Redacted, Schema } from "effect";
import {
  HttpClient,
  HttpClientError,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

import type { GithubAppConfig } from "#/env.ts";
import type { FeedbackIssue } from "#/modules/feedback/lib/issue.ts";

const API_URL = "https://api.github.com";

const REPOSITORY = "ntatoud/zenvie";

const HTTP_SERVER_ERROR = 500;

// GitHub takes a JWT that expires within 10 minutes; `iat` a minute back
// absorbs a clock that runs ahead of GitHub's.
const JWT_BACKDATE_SECONDS = 60;

const JWT_LIFETIME_SECONDS = 540;

const TIMEOUT = Duration.fromInputUnsafe("10 seconds");

const InstallationToken = Schema.Struct({ token: Schema.String });

const FiledIssue = Schema.Struct({
  html_url: Schema.String,
  labels: Schema.Array(Schema.Struct({ name: Schema.String })),
});

/**
 * An issue not filed. `mayBeFiled` when GitHub may have filed it all the
 * same: the issue call timed out, lost its answer, or answered 5xx.
 */
export interface IssueNotFiled {
  readonly mayBeFiled: boolean;
}

const toBase64Url = (text: string) => Buffer.from(text).toString("base64url");

const appJwt = (app: GithubAppConfig, nowSeconds: number) => {
  const header = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));

  const claims = toBase64Url(
    JSON.stringify({
      exp: nowSeconds + JWT_LIFETIME_SECONDS,
      iat: nowSeconds - JWT_BACKDATE_SECONDS,
      iss: app.appId,
    })
  );

  const signature = sign(
    "RSA-SHA256",
    Buffer.from(`${header}.${claims}`),
    Redacted.value(app.privateKey)
  ).toString("base64url");

  return `${header}.${claims}.${signature}`;
};

const notFiled =
  <E extends { readonly message: string }>(mayBeFiled: (error: E) => boolean) =>
  <A, R>(self: Effect.Effect<A, E, R>) =>
    self.pipe(
      Effect.tapError(({ message }) =>
        Effect.logError("Feedback issue not filed", message)
      ),
      Effect.mapError((failure): IssueNotFiled => ({
        mayBeFiled: mayBeFiled(failure),
      }))
    );

const notSent = () => false;

/** GitHub refused the issue: it answered 4xx. A 5xx may follow a filed one. */
const isRefused = (failure: { readonly message: string }) =>
  failure instanceof HttpClientError.HttpClientError &&
  failure.reason._tag === "StatusCodeError" &&
  failure.reason.response.status < HTTP_SERVER_ERROR;

/**
 * Files issues on ntatoud/zenvie as the GitHub App: a JWT traded for an
 * installation token, then the issue: its URL. Fails with `IssueNotFiled`
 * and logs the cause, never a token. Requires an `HttpClient`.
 */

export const makeGithubIssues = Effect.fn("makeGithubIssues")(
  function* makeGithubIssues(app: GithubAppConfig) {
    const client = (yield* HttpClient.HttpClient).pipe(
      HttpClient.mapRequest((request) =>
        request.pipe(
          HttpClientRequest.prependUrl(API_URL),
          HttpClientRequest.acceptJson,
          HttpClientRequest.setHeader("x-github-api-version", "2022-11-28")
        )
      ),
      HttpClient.filterStatusOk
    );

    const installationToken = Effect.gen(function* installationToken() {
      const nowSeconds = Math.floor(
        Duration.toSeconds(Duration.millis(yield* Clock.currentTimeMillis))
      );

      const jwt = yield* Effect.try(() => appJwt(app, nowSeconds));

      const response = yield* client.execute(
        HttpClientRequest.post(
          `/app/installations/${app.installationId}/access_tokens`
        ).pipe(HttpClientRequest.bearerToken(jwt))
      );

      return yield* HttpClientResponse.schemaBodyJson(InstallationToken)(
        response
      );
    }).pipe(Effect.timeout(TIMEOUT), notFiled(notSent));

    const file = Effect.fn("GithubIssues.file")(function* file(
      issue: FeedbackIssue
    ) {
      const { token } = yield* installationToken;

      const request = yield* HttpClientRequest.post(
        `/repos/${REPOSITORY}/issues`
      ).pipe(
        HttpClientRequest.bearerToken(token),
        HttpClientRequest.bodyJson({
          body: issue.body,
          labels: issue.labels,
          title: issue.title,
        }),
        notFiled(notSent)
      );

      const filed = yield* client.execute(request).pipe(
        Effect.flatMap(HttpClientResponse.schemaBodyJson(FiledIssue)),
        Effect.timeout(TIMEOUT),
        notFiled((failure) => !isRefused(failure))
      );

      // GitHub drops the labels it refuses without failing the call.
      const kept = new Set(filed.labels.map(({ name }) => name));
      const dropped = issue.labels.filter((label) => !kept.has(label));

      if (dropped.length > 0) {
        yield* Effect.logWarning("Feedback issue filed without labels", {
          dropped,
          url: filed.html_url,
        });
      }

      return filed.html_url;
    });

    return file;
  }
);
