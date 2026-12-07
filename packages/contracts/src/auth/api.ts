import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
  OpenApi,
} from "effect/http-api";

import { DevSignInInput, DevSignInUnavailable } from "#/auth/dev-sign-in.ts";
import { EmailAlreadyUsed } from "#/auth/email-already-used.ts";
import { PasswordResetRequest } from "#/auth/password-reset.ts";
import { SignInInput, SignInRefused } from "#/auth/sign-in.ts";
import { SignedUpUser, SignUpInput } from "#/auth/sign-up.ts";
import { FeatureOff } from "#/feature-flags/feature-flag.ts";
import {
  HTTP_ACCEPTED,
  HTTP_CONFLICT,
  HTTP_CREATED,
  HTTP_NOT_FOUND,
  HTTP_UNAUTHORIZED,
} from "#/http-status.ts";
import { HandleAlreadyUsed } from "#/users/handle.ts";

export class AppAuthApi extends HttpApiGroup.make("auth")
  .add(
    HttpApiEndpoint.post("signUp", "/auth/sign-up", {
      error: [
        EmailAlreadyUsed.pipe(HttpApiSchema.status(HTTP_CONFLICT)),
        HandleAlreadyUsed.pipe(HttpApiSchema.status(HTTP_CONFLICT)),
      ],
      payload: SignUpInput,
      success: SignedUpUser.pipe(HttpApiSchema.status(HTTP_CREATED)),
    }).annotateMerge(
      OpenApi.annotations({
        description:
          "Creates a User and signs them in: the answer sets the Session cookie. 409 when the email or the Handle is already used.",
      })
    )
  )
  .add(
    HttpApiEndpoint.post("signIn", "/auth/sign-in", {
      error: SignInRefused.pipe(HttpApiSchema.status(HTTP_UNAUTHORIZED)),
      payload: SignInInput,
    }).annotateMerge(
      OpenApi.annotations({
        description:
          "Signs a User in by their email or their Handle, and sets the Session cookie. 401 SignInRefused when no User has it or the password is wrong.",
      })
    )
  )
  .add(
    HttpApiEndpoint.post("devSignIn", "/auth/dev-sign-in", {
      error: DevSignInUnavailable.pipe(HttpApiSchema.status(HTTP_NOT_FOUND)),
      payload: DevSignInInput,
    }).annotateMerge(
      OpenApi.annotations({
        description:
          "Signs in as a User of `pnpm db:seed`, by email, and sets the Session cookie. Development only: 404 when the server is not in development or no seeded User has that email.",
      })
    )
  )
  .add(
    HttpApiEndpoint.post("requestPasswordReset", "/auth/password-reset", {
      error: FeatureOff.pipe(HttpApiSchema.status(HTTP_NOT_FOUND)),
      payload: PasswordResetRequest,
      success: HttpApiSchema.Empty(HTTP_ACCEPTED),
    }).annotateMerge(
      OpenApi.annotations({
        description:
          "Asks for a Reset email to the given email, in the Language of the request. 202 whether or not a User has that email, and whether or not a limit held it back: nothing tells them apart. 404 FeatureOff while the password-reset flag is off.",
      })
    )
  )
  .annotateMerge(
    OpenApi.annotations({
      description:
        "Our own auth actions, beside yielded's `session` group: yielded has no browser action for Sign-up, and its Sign-in takes an email alone. Sign-in takes an email or a Handle. Sign-up creates the User and signs them in with the Session cookie. Dev sign-in, answered only when the server runs in development, signs in as a User of `pnpm db:seed` by email.",
    })
  ) {}
