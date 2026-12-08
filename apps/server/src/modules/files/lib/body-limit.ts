import { ByteSize, Effect } from "effect";
import {
  HttpIncomingMessage,
  HttpServerError,
  HttpServerRequest,
} from "effect/http";

import { PictureTooLarge } from "@zenvie/contracts/profile-pictures/profile-picture";

/**
 * An upload's body limit, as a middleware: the endpoint decodes its payload,
 * reading the whole body, before its handler checks the size, so this refuses
 * a declared length over `maxBytes` unread, and stops reading a body that
 * declares none at `maxBytes`.
 */
export const limitBodyTo = (maxBytes: number) =>
  Effect.fn("PictureBodyLimit")(function* pictureBodyLimit<A, E, R>(
    httpEffect: Effect.Effect<A, E, R>
  ) {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const declared = Number(request.headers["content-length"] ?? 0);

    if (declared > maxBytes) {
      return yield* Effect.fail(PictureTooLarge.make({}));
    }

    return yield* httpEffect.pipe(
      Effect.provideService(
        HttpIncomingMessage.MaxBodySize,
        ByteSize.bytes(maxBytes)
      ),
      Effect.catchDefect((defect) =>
        HttpServerError.isHttpServerError(defect) &&
        defect.reason._tag === "RequestParseError" &&
        defect.reason.reason === "BodyTooLarge"
          ? Effect.fail(PictureTooLarge.make({}))
          : Effect.die(defect)
      )
    );
  });
