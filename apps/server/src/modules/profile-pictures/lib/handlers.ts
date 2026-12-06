import { Effect } from "effect";
import { HttpEffect, HttpServerResponse } from "effect/http";
import { HttpApiBuilder, HttpApiSchema } from "effect/http-api";

import { Api } from "@zenvie/contracts/api";

import { ProfilePictures } from "#/modules/profile-pictures/lib/service.ts";

// Its URL carries its hash, so an answer never changes: the CDN and the
// browser keep it a year (ADR 0012).
const FOREVER = "public, max-age=31536000, immutable";

const headers = {
  "cache-control": FOREVER,
  "netlify-cdn-cache-control": FOREVER,
};

const keepForever = HttpEffect.appendPreResponseHandler((_request, response) =>
  Effect.succeed(HttpServerResponse.setHeaders(response, headers))
);

export const ProfilePicturesHandlers = HttpApiBuilder.group(
  Api,
  "profilePictures",
  Effect.fn(function* ProfilePicturesHandlers(handlers) {
    const pictures = yield* ProfilePictures;

    return handlers.handleAll({
      picture: ({ params }) =>
        pictures.bytesOf(params.id, params.hash).pipe(
          Effect.tap(() => keepForever),
          Effect.map((body) => HttpApiSchema.withHeaders({ body, headers }))
        ),
    });
  })
);
