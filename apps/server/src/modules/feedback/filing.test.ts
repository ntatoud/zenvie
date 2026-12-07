import { generateKeyPairSync, verify } from "node:crypto";

import { ConfigProvider, Logger, Schema } from "effect";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { FEEDBACK_LIMIT } from "@zenvie/contracts/feedback/feedback";

import {
  testApp,
  callAs,
  feedbackBody,
  sendFeedbackTimes,
  signUpNext,
  TEST_APP_URL,
  TestDatabase,
} from "#/modules/testing/index.ts";
import type { TestUser as User } from "#/modules/testing/index.ts";

// A bundle built for production, as Netlify bakes it, before `env.ts` loads.
vi.hoisted(() => {
  globalThis.__NETLIFY_CONTEXT__ = "production";
});

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { format: "pem", type: "pkcs8" },
  publicKeyEncoding: { format: "pem", type: "spki" },
});

const ProductionEnv = ConfigProvider.layer(
  ConfigProvider.fromEnvRecord({
    APP_URL: TEST_APP_URL,
    GITHUB_APP_ID: "1234",
    GITHUB_APP_INSTALLATION_ID: "5678",
    GITHUB_APP_PRIVATE_KEY: Buffer.from(privateKey).toString("base64"),
  })
);

const INSTALLATION_TOKEN = "ghs_installation_token";

const ISSUE_URL = "https://github.com/ntatoud/zenvie/issues/42";

interface GithubCall {
  readonly authorization: string | null;
  readonly body: unknown;
  readonly method: string;
  readonly url: string;
}

const calls: GithubCall[] = [];

/**
 * How GitHub answers an issue: files it, keeping only some labels, fails, or
 * files it and loses the answer (`answerLost`).
 */
interface GithubBehaviour {
  answerLost: boolean;
  issueStatus: number;
  keptLabels: (labels: readonly string[]) => readonly string[];
}

const filesEverything = (): GithubBehaviour => ({
  answerLost: false,
  issueStatus: 201,
  keptLabels: (labels) => labels,
});

let github = filesEverything();

const IssueRequest = Schema.Struct({
  body: Schema.String,
  labels: Schema.Array(Schema.String),
  title: Schema.String,
});

const decodeIssueRequest = Schema.decodeUnknownSync(IssueRequest);

const record = async (request: Request) => {
  const text = await request.clone().text();

  calls.push({
    authorization: request.headers.get("authorization"),
    body: text === "" ? undefined : JSON.parse(text),
    method: request.method,
    url: request.url,
  });

  return text;
};

const githubServer = setupServer(
  http.post(
    "https://api.github.com/app/installations/:installation/access_tokens",
    async ({ request }) => {
      await record(request);

      return HttpResponse.json(
        { expires_at: "2099-01-01T00:00:00Z", token: INSTALLATION_TOKEN },
        { status: 201 }
      );
    }
  ),
  http.post(
    "https://api.github.com/repos/ntatoud/zenvie/issues",
    async ({ request }) => {
      const text = await record(request);

      if (github.answerLost) {
        return HttpResponse.error();
      }

      if (github.issueStatus !== 201) {
        return HttpResponse.json(
          { message: "Service unavailable" },
          { status: github.issueStatus }
        );
      }

      const { labels } = decodeIssueRequest(JSON.parse(text));

      return HttpResponse.json(
        {
          html_url: ISSUE_URL,
          labels: github.keptLabels(labels).map((name) => ({ name })),
        },
        { status: 201 }
      );
    }
  )
);

// What the server logs, each entry its messages.
const logged: unknown[][] = [];

const CapturedLogs = Logger.layer([
  Logger.make(({ message }) => {
    logged.push(Array.isArray(message) ? message : [message]);
  }),
]);

const handler = testApp(TestDatabase, {
  env: ProductionEnv,
  layers: [CapturedLogs],
});

const signUp = async () => await signUpNext(handler, "filing_user");

const send = async (user: User) =>
  await callAs(handler, user, "POST", "/feedback", feedbackBody());

const decodeJwt = Schema.decodeUnknownSync(
  Schema.Struct({ exp: Schema.Int, iat: Schema.Int, iss: Schema.String })
);

/** The claims of `jwt`, once its RS256 signature checks out with the App's public key. */
const verifiedClaims = (jwt: string) => {
  const [header = "", claims = "", signature = ""] = jwt.split(".");

  expect(
    verify(
      "RSA-SHA256",
      Buffer.from(`${header}.${claims}`),
      publicKey,
      Buffer.from(signature, "base64url")
    )
  ).toBeTruthy();

  return decodeJwt(JSON.parse(Buffer.from(claims, "base64url").toString()));
};

describe("filing Feedback in production", () => {
  beforeAll(() => {
    githubServer.listen({ onUnhandledFrame: "error" });
  });

  beforeEach(() => {
    calls.length = 0;
    logged.length = 0;
    github = filesEverything();
    githubServer.resetHandlers();
  });

  afterAll(() => {
    githubServer.close();
  });

  it("answers the URL of the issue it filed", async () => {
    const user = await signUp();

    const response = await send(user);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual({
      issueUrl: ISSUE_URL,
    });
  });

  it("trades a JWT the App signed for an installation token", async () => {
    const user = await signUp();
    const before = Math.floor(Date.now() / 1000);

    await send(user);

    const [tokenCall] = calls;

    expect([tokenCall?.method, tokenCall?.url]).toStrictEqual([
      "POST",
      "https://api.github.com/app/installations/5678/access_tokens",
    ]);

    const claims = verifiedClaims(
      tokenCall?.authorization?.replace(/^Bearer /u, "") ?? ""
    );

    expect(claims.iss).toBe("1234");
    expect(claims.iat).toBeLessThanOrEqual(before);
    // GitHub refuses a JWT that lives over 10 minutes.
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(600);
  });

  it("files the issue on ntatoud/zenvie with that token", async () => {
    const user = await signUp();

    await send(user);

    const [, issueCall] = calls;

    expect({ ...issueCall, body: undefined }).toStrictEqual({
      authorization: `Bearer ${INSTALLATION_TOKEN}`,
      body: undefined,
      method: "POST",
      url: "https://api.github.com/repos/ntatoud/zenvie/issues",
    });

    const issue = decodeIssueRequest(issueCall?.body);

    expect([issue.title, issue.labels]).toStrictEqual([
      "The Wish list does not scroll on my phone.",
      ["feedback", "triage", "type:bug"],
    ]);
    expect(issue.body).toContain("- Route: `/wishlists/$id`");
  });

  it("answers 502 when GitHub refuses the issue, and the send does not count", async () => {
    const user = await signUp();

    await sendFeedbackTimes(handler, user, FEEDBACK_LIMIT - 1);

    github.issueStatus = 422;

    const failed = await send(user);

    expect(failed.status).toBe(502);
    await expect(failed.json()).resolves.toStrictEqual({
      _tag: "FeedbackNotFiled",
    });

    github.issueStatus = 201;

    // The failed send left room for one more.
    await expect(sendFeedbackTimes(handler, user, 2)).resolves.toStrictEqual([
      200, 429,
    ]);
  });

  it("keeps the send counted when GitHub may have filed the issue", async () => {
    const user = await signUp();

    await sendFeedbackTimes(handler, user, FEEDBACK_LIMIT - 1);

    github.answerLost = true;

    const lost = await send(user);

    expect(lost.status).toBe(502);

    github.answerLost = false;

    // A retry could file the issue twice: the lost send took the last room.
    await expect(send(user)).resolves.toHaveProperty("status", 429);
  });

  it("logs a failure without the token", async () => {
    const user = await signUp();

    github.issueStatus = 503;

    await send(user);

    const logs = JSON.stringify(logged);

    expect(logs).toContain("Feedback issue not filed");
    expect(logs).not.toContain(INSTALLATION_TOKEN);
  });

  it("warns when GitHub dropped a label", async () => {
    const user = await signUp();

    github.keptLabels = (labels) =>
      labels.filter((label) => label !== "type:bug");

    await send(user);

    expect(
      logged.find(
        ([message]) => message === "Feedback issue filed without labels"
      )?.[1]
    ).toStrictEqual({ dropped: ["type:bug"], url: ISSUE_URL });
  });

  it("warns of nothing when every label stuck", async () => {
    const user = await signUp();

    await send(user);

    expect(
      logged.some(
        ([message]) => message === "Feedback issue filed without labels"
      )
    ).toBeFalsy();
  });
});
