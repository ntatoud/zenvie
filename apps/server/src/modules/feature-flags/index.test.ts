import { Effect, Layer, Schema } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import {
  HttpApi,
  HttpApiBuilder,
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
} from "effect/http-api";
import { afterAll, describe, expect, it } from "vite-plus/test";

import { FeatureOff } from "@zenvie/contracts/feature-flags/feature-flag";

import { AppLayer } from "#/app.ts";
import { FeatureFlags } from "#/modules/feature-flags/index.ts";
import {
  apiRequest,
  bodyOf,
  callAs,
  cookiesOf,
  lazyWebHandler,
  SeededDatabase,
  signInRequest,
  statusOf,
  TEST_APP_URL,
  testApp,
  TestEmails,
  TestEnv,
} from "#/modules/testing/index.ts";

const flagsWith = (christmas: boolean) => ({
  "christmas-theme": christmas,
  tour: false,
});

const handler = testApp(SeededDatabase);

const list = async () =>
  await callAs(handler, undefined, "GET", "/feature-flags");

const listed = async () =>
  await bodyOf(Schema.Record(Schema.String, Schema.Boolean), list());

const set = async (name: string, enabled: boolean, user?: { cookie: string }) =>
  await callAs(handler, user, "PUT", `/feature-flags/${name}`, { enabled });

const signedInAs = async (email: string) => ({
  cookie: cookiesOf(await handler(signInRequest({ email }))),
});

describe("/api/feature-flags", () => {
  it("answers every flag off to a visitor before an Admin turns one on", async () => {
    const response = await list();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual(flagsWith(false));
  });

  it("turns a flag on and off for everyone, at once, when an Admin sets it", async () => {
    const admin = await signedInAs("admin@zenvie.dev");

    const on = await set("christmas-theme", true, admin);

    expect(on.status).toBe(200);
    await expect(on.json()).resolves.toStrictEqual(flagsWith(true));
    await expect(listed()).resolves.toStrictEqual(flagsWith(true));

    await set("christmas-theme", false, admin);

    await expect(listed()).resolves.toStrictEqual(flagsWith(false));
  });
});

describe("/api/feature-flags, set by an Admin or not", () => {
  it("answers 400 to a name no flag has", async () => {
    const admin = await signedInAs("admin@zenvie.dev");

    await expect(statusOf(set("no-such-flag", true, admin))).resolves.toBe(400);
  });

  it.each([
    [
      "403 Forbidden to a User without a Role who sets a flag",
      403,
      "Forbidden",
      "user@zenvie.dev",
    ],
    ["401 SignedOut to a visitor who sets a flag", 401, "SignedOut", undefined],
  ])("answers %s", async (_case, status, tag, email) => {
    const user = email === undefined ? undefined : await signedInAs(email);

    const response = await set("christmas-theme", true, user);

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toStrictEqual({ _tag: tag });
  });
});

/** A test-only endpoint of a feature behind the `christmas-theme` flag. */
class FlaggedApi extends HttpApi.make("flagged").add(
  HttpApiGroup.make("flagged").add(
    HttpApiEndpoint.get("christmas", "/api/test/christmas", {
      error: FeatureOff.pipe(HttpApiSchema.status(404)),
    })
  )
) {}

const FlaggedRoutes = HttpApiBuilder.layer(FlaggedApi).pipe(
  Layer.provide(
    HttpApiBuilder.group(
      FlaggedApi,
      "flagged",
      Effect.fn(function* FlaggedHandlers(handlers) {
        const flags = yield* FeatureFlags;

        return handlers.handle("christmas", () =>
          flags.requireOn("christmas-theme")
        );
      })
    )
  ),
  Layer.provide(FeatureFlags.layer),
  Layer.provide(HttpServer.layerServices)
);

const christmas = () => new Request(`${TEST_APP_URL}/api/test/christmas`);

describe("an endpoint behind a Feature flag", () => {
  const flagged = lazyWebHandler(() =>
    HttpRouter.toWebHandler(
      Layer.mergeAll(AppLayer, FlaggedRoutes).pipe(
        Layer.provide([SeededDatabase, TestEnv, TestEmails])
      ),
      { disableLogger: true }
    )
  );

  afterAll(flagged.dispose);

  it("answers 404 FeatureOff while its flag is off, and runs once it is on", async () => {
    const off = await flagged.handler(christmas());

    expect(off.status).toBe(404);
    await expect(off.json()).resolves.toStrictEqual({ _tag: "FeatureOff" });

    const admin = cookiesOf(
      await flagged.handler(signInRequest({ email: "admin@zenvie.dev" }))
    );

    await flagged.handler(
      apiRequest("PUT", "/feature-flags/christmas-theme", admin, {
        enabled: true,
      })
    );

    const on = await flagged.handler(christmas());

    expect(on.status).toBe(204);
  });
});
