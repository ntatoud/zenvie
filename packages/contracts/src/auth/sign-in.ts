import { Schema, SchemaTransformation } from "effect";

import { validationMessage } from "#/validation-message.ts";

const LOGIN_MAX_LENGTH = 320;

/**
 * What a User signs in with: their email, or their Handle, with or without its
 * `@`. Trimmed and lowercased, as both are stored. The server tells them
 * apart: a value with an `@` past its first character is an email.
 */
export const Login = Schema.String.pipe(
  Schema.decode(
    SchemaTransformation.composeTransformation(
      SchemaTransformation.trim(),
      SchemaTransformation.toLowerCase()
    )
  )
).check(
  Schema.isNonEmpty(validationMessage("validation_login_required")),
  Schema.isMaxLength(LOGIN_MAX_LENGTH)
);

/**
 * A password the User types to prove who they are. No length rule: it would
 * hint at the password policy before the API says the password is wrong.
 */
export const CurrentPassword = Schema.String.check(
  Schema.isNonEmpty(validationMessage("validation_current_password_required"))
);

export const SignInInput = Schema.Struct({
  login: Login,
  password: CurrentPassword,
});

/**
 * Sign-in refused: no User has this email or Handle, or the password is
 * wrong. One answer for all, so it never says whether a User exists.
 */
export const SignInRefused = Schema.TaggedStruct("SignInRefused", {});
