import { ByteSize, Effect, Layer } from "effect";
import {
  HttpIncomingMessage,
  HttpServerError,
  HttpServerRequest,
} from "effect/http";

import { PictureBodyLimit } from "@zenvie/contracts/profile-pictures/body-limit";
import {
  PictureTooLarge,
  PROFILE_PICTURE_MAX_BYTES,
} from "@zenvie/contracts/profile-pictures/profile-picture";

/**
 * The endpoint decodes its payload, reading the whole body, before its
 * handler checks the size: this refuses a declared length over the limit
 * unread, and stops reading a body that declares none at the limit.
 */
export const PictureBodyLimitLive = Layer.succeed(
  PictureBodyLimit,
  Effect.fn("PictureBodyLimit")(function* pictureBodyLimit(httpEffect) {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const declared = Number(request.headers["content-length"] ?? 0);

    if (declared > PROFILE_PICTURE_MAX_BYTES) {
      return yield* Effect.fail(PictureTooLarge.make({}));
    }

    return yield* httpEffect.pipe(
      Effect.provideService(
        HttpIncomingMessage.MaxBodySize,
        ByteSize.bytes(PROFILE_PICTURE_MAX_BYTES)
      ),
      Effect.catchDefect((defect) =>
        HttpServerError.isHttpServerError(defect) &&
        defect.reason._tag === "RequestParseError" &&
        defect.reason.reason === "BodyTooLarge"
          ? Effect.fail(PictureTooLarge.make({}))
          : Effect.die(defect)
      )
    );
  })
);
