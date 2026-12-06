import { Effect, Layer } from "effect";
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
  cookiesOf,
  lazyWebHandler,
  SeededDatabase,
  signInRequest,
  TEST_APP_URL,
  testApp,
  TestEmails,
  TestEnv,
} from "#/modules/testing/index.ts";

const list = (): Request => new Request(`${TEST_APP_URL}/api/feature-flags`);

const set = (name: string, enabled: boolean, cookie?: string): Request => {
  const headers = new Headers({ "content-type": "application/json" });

  if (cookie !== undefined) {
    headers.set("cookie", cookie);
  }

  return new Request(`${TEST_APP_URL}/api/feature-flags/${name}`, {
    body: JSON.stringify({ enabled }),
    headers,
    method: "PUT",
  });
};

const handler = testApp(SeededDatabase);

const signedInAs = async (email: string): Promise<string> =>
  cookiesOf(await handler(signInRequest({ email })));

describe("/api/feature-flags", () => {
  it("answers every flag off to a visitor before an Admin turns one on", async () => {
    const response = await handler(list());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual({
      "christmas-theme": false,
      tour: false,
    });
  });

  it("turns a flag on and off for everyone, at once, when an Admin sets it", async () => {
    const admin = await signedInAs("admin@zenvie.dev");

    const on = await handler(set("christmas-theme", true, admin));

    expect(on.status).toBe(200);
    await expect(on.json()).resolves.toStrictEqual({
      "christmas-theme": true,
      tour: false,
    });
    const afterOn = await handler(list());
    await expect(afterOn.json()).resolves.toStrictEqual({
      "christmas-theme": true,
      tour: false,
    });

    await handler(set("christmas-theme", false, admin));

    const afterOff = await handler(list());
    await expect(afterOff.json()).resolves.toStrictEqual({
      "christmas-theme": false,
      tour: false,
    });
  });
});

describe("/api/feature-flags, set by an Admin or not", () => {
  it("answers 400 to a name no flag has", async () => {
    const response = await handler(
      set("no-such-flag", true, await signedInAs("admin@zenvie.dev"))
    );

    expect(response.status).toBe(400);
  });

  it("answers 403 Forbidden to a User without a Role who sets a flag", async () => {
    const response = await handler(
      set("christmas-theme", true, await signedInAs("user@zenvie.dev"))
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "Forbidden",
    });
  });

  it("answers 401 SignedOut to a visitor who sets a flag", async () => {
    const response = await handler(set("christmas-theme", true));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toStrictEqual({
      _tag: "SignedOut",
    });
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

const christmas = (): Request =>
  new Request(`${TEST_APP_URL}/api/test/christmas`);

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

    await flagged.handler(set("christmas-theme", true, admin));

    const on = await flagged.handler(christmas());

    expect(on.status).toBe(204);
  });
});
