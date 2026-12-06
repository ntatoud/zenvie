import { describe, expect, it } from "vite-plus/test";

import {
  browserHeaders,
  cookiesOf,
  FailingEmails,
  recordedEmails,
  signUpRequest,
  TEST_APP_URL,
  testApp,
  TestDatabase,
} from "#/modules/testing/index.ts";

const PASSWORD = "correct horse battery";

/** A Sign-up of `handle`, with `headers` beside the web app's own. */
const signUp = (handle: string, headers: Record<string, string> = {}) => {
  const request = signUpRequest({
    displayName: "Alice Martin",
    email: `${handle}@example.com`,
    handle,
    password: PASSWORD,
  });

  return new Request(request, {
    headers: { ...browserHeaders, ...headers },
  });
};

const getSession = (cookie: string): Request =>
  new Request(`${TEST_APP_URL}/api/auth/getSession`, {
    body: JSON.stringify({}),
    headers: { ...browserHeaders, cookie },
    method: "POST",
  });

describe("the Welcome email at Sign-up", () => {
  const emails = recordedEmails();
  const handler = testApp(TestDatabase, { emails: emails.layer });

  it("goes once to the new User, in HTML and plain text, naming their Handle, in English by default", async () => {
    const response = await handler(signUp("alice"));

    expect(response.status).toBe(201);
    expect(
      emails.sent.map(({ subject, to }) => ({ subject, to }))
    ).toStrictEqual([
      { subject: "Welcome to Zenvie", to: "alice@example.com" },
    ]);
    expect(emails.sent[0]?.text).toMatch(
      /Hi Alice Martin,[\s\S]*@alice\b[\s\S]*http:\/\/localhost:3000\//u
    );
    expect(emails.sent[0]?.html).toContain('href="http://localhost:3000/"');
  });

  it("is in French for a request in French", async () => {
    emails.sent.length = 0;

    await handler(signUp("bruno", { "accept-language": "fr-FR,fr;q=0.9" }));

    expect(emails.sent).toHaveLength(1);
    expect(emails.sent[0]?.subject).toBe("Bienvenue sur Zenvie");
    expect(emails.sent[0]?.text).toContain("@bruno");
  });

  it("follows the language cookie over Accept-Language", async () => {
    emails.sent.length = 0;

    await handler(
      signUp("chloe", { "accept-language": "en-US", cookie: "language=fr" })
    );

    expect(emails.sent[0]?.subject).toBe("Bienvenue sur Zenvie");
  });

  it("is not sent for a refused Sign-up", async () => {
    emails.sent.length = 0;

    const response = await handler(signUp("alice"));

    expect(response.status).toBe(409);
    expect(emails.sent).toHaveLength(0);
  });
});

describe("a Welcome email the transport refuses", () => {
  const handler = testApp(TestDatabase, { emails: FailingEmails });

  it("leaves the Sign-up standing and the User signed in", async () => {
    const response = await handler(signUp("dora"));

    expect(response.status).toBe(201);

    const session = await handler(getSession(cookiesOf(response)));

    await expect(session.json()).resolves.toMatchObject({ _tag: "Success" });
  });
});
