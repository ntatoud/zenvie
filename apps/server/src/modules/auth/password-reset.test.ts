import { Duration, Layer } from "effect";
import { HttpRouter } from "effect/http";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vite-plus/test";

import {
  PASSWORD_RESET_EMAIL_LIMIT,
  PASSWORD_RESET_NETWORK_LIMIT,
} from "@zenvie/contracts/auth/password-reset";

import { AppLayer } from "#/app.ts";
import { ResetAnswerFloor } from "#/modules/auth/index.ts";
import {
  browserHeaders,
  cookiesOf,
  lazyWebHandler,
  recordedEmails,
  SeededDatabase,
  signInRequest,
  signUpUser,
  TEST_APP_URL,
  TestEnv,
} from "#/modules/testing/index.ts";

const emails = recordedEmails();

// Short, so the suite stays quick, yet longer than a send to `emails` takes.
const FLOOR_MILLIS = 300;

const { handler, dispose } = lazyWebHandler(() =>
  HttpRouter.toWebHandler(
    AppLayer.pipe(
      Layer.provide([
        SeededDatabase,
        TestEnv,
        emails.layer,
        Layer.succeed(ResetAnswerFloor, Duration.millis(FLOOR_MILLIS)),
      ])
    ),
    { disableLogger: true }
  )
);

let networks = 0;

/**
 * A Password reset request for `email`, as the web app sends it, from a
 * network of its own unless `network` says which.
 */
const requestReset = async (
  email: string,
  headers: Record<string, string> = {}
) => {
  networks += 1;

  return await handler(
    new Request(`${TEST_APP_URL}/api/auth/password-reset`, {
      body: JSON.stringify({ email }),
      headers: {
        ...browserHeaders,
        "x-nf-client-connection-ip": `192.0.2.${networks}`,
        ...headers,
      },
      method: "POST",
    })
  );
};

/**
 * The status of a Password reset request for each of `addresses`, sent one after
 * the other, as the limits count them.
 */
const requestInTurn = async (
  addresses: readonly string[],
  headers: Record<string, string> = {}
): Promise<number[]> => {
  const [email, ...rest] = addresses;

  if (email === undefined) {
    return [];
  }

  const { status } = await requestReset(email, headers);

  return [status, ...(await requestInTurn(rest, headers))];
};

const setPasswordReset = async (enabled: boolean) => {
  const admin = cookiesOf(
    await handler(signInRequest({ email: "admin@zenvie.dev" }))
  );

  await handler(
    new Request(`${TEST_APP_URL}/api/feature-flags/password-reset`, {
      body: JSON.stringify({ enabled }),
      headers: { "content-type": "application/json", cookie: admin },
      method: "PUT",
    })
  );
};

/** How long a Password reset request for `email` takes to answer. */
const timed = async (email: string) => {
  const started = performance.now();

  await requestReset(email);

  return performance.now() - started;
};

/** The link of the Reset email `email` holds. */
const linkOf = (email: { readonly text: string } | undefined) =>
  /http:\/\/localhost:3000\/reset-password\?token=eal1\.[\w-]+/u.exec(
    email?.text ?? ""
  )?.[0];

describe("a Password reset request", () => {
  beforeEach(() => {
    emails.sent.length = 0;
  });

  afterAll(dispose);

  describe("while the password-reset flag is off", () => {
    it("answers 404 FeatureOff and sends nothing", async () => {
      await signUpUser(handler, "flag_off");
      emails.sent.length = 0;

      const response = await requestReset("flag_off@example.com");

      expect(response.status).toBe(404);
      await expect(response.json()).resolves.toStrictEqual({
        _tag: "FeatureOff",
      });
      expect(emails.sent).toHaveLength(0);
    });
  });

  describe("while the password-reset flag is on", () => {
    beforeAll(async () => {
      await setPasswordReset(true);
    });

    it("sends a User's email a Reset email linking to /reset-password", async () => {
      await signUpUser(handler, "reset_alice");
      emails.sent.length = 0;

      const response = await requestReset("Reset_Alice@Example.com");

      expect(response.status).toBe(202);
      expect(
        emails.sent.map(({ subject, to }) => ({ subject, to }))
      ).toStrictEqual([
        {
          subject: "Reset your Zenvie password",
          to: "reset_alice@example.com",
        },
      ]);
      expect(linkOf(emails.sent[0])).toBeDefined();
      expect(emails.sent[0]?.html).toContain(
        "http://localhost:3000/reset-password?token=eal1."
      );
    });

    it("words the Reset email in the Language of the request", async () => {
      await signUpUser(handler, "reset_bruno");
      emails.sent.length = 0;

      await requestReset("reset_bruno@example.com", {
        "accept-language": "fr-FR,fr;q=0.9",
      });

      expect(emails.sent[0]?.subject).toBe(
        "Réinitialisez votre mot de passe Zenvie"
      );
    });

    it("answers no sooner than the floor, whether or not a User has the email", async () => {
      await signUpUser(handler, "reset_timing");

      await expect(
        timed("reset_timing@example.com")
      ).resolves.toBeGreaterThanOrEqual(FLOOR_MILLIS);
      await expect(
        timed("nobody_timing@example.com")
      ).resolves.toBeGreaterThanOrEqual(FLOOR_MILLIS);
    });

    it("answers an email no User has the same, and sends nothing", async () => {
      const response = await requestReset("nobody@example.com");

      expect(response.status).toBe(202);
      expect(emails.sent).toHaveLength(0);
    });

    it("sends a new link each time, up to the limit per email, then nothing, with the same answer", async () => {
      await signUpUser(handler, "reset_chloe");
      emails.sent.length = 0;

      const statuses = await requestInTurn(
        Array.from(
          { length: PASSWORD_RESET_EMAIL_LIMIT + 1 },
          () => "reset_chloe@example.com"
        )
      );

      expect(statuses).toStrictEqual(
        Array.from({ length: PASSWORD_RESET_EMAIL_LIMIT + 1 }, () => 202)
      );
      expect(emails.sent).toHaveLength(PASSWORD_RESET_EMAIL_LIMIT);
      expect(new Set(emails.sent.map(linkOf)).size).toBe(
        PASSWORD_RESET_EMAIL_LIMIT
      );
    });

    it("holds back a network past its limit, whatever the email", async () => {
      await signUpUser(handler, "reset_dora");
      emails.sent.length = 0;

      const network = { "x-nf-client-connection-ip": "198.51.100.7" };

      await requestInTurn(
        Array.from(
          { length: PASSWORD_RESET_NETWORK_LIMIT },
          (_, stranger) => `stranger${stranger}@example.com`
        ),
        network
      );

      const response = await requestReset("reset_dora@example.com", network);

      expect(response.status).toBe(202);
      expect(emails.sent).toHaveLength(0);
    });
  });
});
