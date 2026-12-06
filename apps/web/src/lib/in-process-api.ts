import { getRequest } from "@tanstack/react-start/server";
import { Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { HttpApiClient } from "effect/http-api";

import { Api } from "@zenvie/contracts/api";
import { handler } from "@zenvie/server/handler";

const inProcessFetch: typeof globalThis.fetch = async (input, init) =>
  await handler(new Request(input, init));

/**
 * Server only, inside a `createServerFn` handler: runs `call` with the typed
 * client of `Api`, served in process with the incoming request's cookies, so
 * the API itself verifies the Session.
 */
export const callApiInProcess = async <A, E>(
  call: (api: HttpApiClient.ForApi<typeof Api>) => Effect.Effect<A, E>
): Promise<A> => {
  const request = getRequest();
  const cookie = request.headers.get("cookie") ?? "";

  return await Effect.runPromise(
    HttpApiClient.make(Api, {
      baseUrl: new URL(request.url).origin,
      transformClient: HttpClient.mapRequest(
        HttpClientRequest.setHeader("cookie", cookie)
      ),
    }).pipe(
      Effect.flatMap(call),
      Effect.provide(FetchHttpClient.layer),
      Effect.provideService(FetchHttpClient.Fetch, inProcessFetch)
    )
  );
};
