import { Email as YieldedEmail } from "@yielded/auth/Schema";
import { Schema, SchemaTransformation } from "effect";

import { Handle } from "#/users/handle.ts";
import { validationMessage } from "#/validation-message.ts";

export const DISPLAY_NAME_MAX_LENGTH = 50;

export const PASSWORD_MIN_LENGTH = 12;

// yielded's Email takes 320, but its password screening refuses an account
// name over 256 characters: the email is that account name.
const EMAIL_MAX_LENGTH = 256;

// yielded's own rule: ASCII addresses with a dotted domain. It refuses
// anything else after our check, which answers 500, so the contract refuses it
// first, with a 400.
const isYieldedEmail = Schema.is(YieldedEmail);

export const Email = Schema.String.pipe(
  Schema.decode(
    SchemaTransformation.composeTransformation(
      SchemaTransformation.trim(),
      SchemaTransformation.toLowerCase()
    )
  )
).check(
  Schema.isNonEmpty(validationMessage("validation_email_required")),
  Schema.makeFilter(
    (value: string) => value === "" || isYieldedEmail(value),
    validationMessage("validation_email_invalid")
  ),
  Schema.makeFilter(
    (value: string) => value.length <= EMAIL_MAX_LENGTH,
    validationMessage("validation_email_too_long", { max: EMAIL_MAX_LENGTH })
  )
);

/** Counted in characters (code points), as yielded counts: "😀" is one. */
const characterCount = (value: string): number => {
  let count = 0;

  for (const _character of value) {
    count += 1;
  }

  return count;
};

/** Trimmed, 1 to 50 characters; need not be unique. */
export const DisplayName = Schema.String.pipe(
  Schema.decode(SchemaTransformation.trim())
).check(
  Schema.isNonEmpty(validationMessage("validation_display_name_required")),
  Schema.makeFilter(
    (value: string) => characterCount(value) <= DISPLAY_NAME_MAX_LENGTH,
    validationMessage("validation_display_name_too_long", {
      max: DISPLAY_NAME_MAX_LENGTH,
    })
  )
);

export const PASSWORD_MAX_LENGTH = 1024;

const PASSWORD_MAX_BYTES = 4096;

// yielded's own test: with the `u` flag, a surrogate pair is one character
// and only a lone surrogate matches the class.
const NO_LONE_SURROGATE = /^[^\uD800-\uDFFF]*$/u;

const byteCount = (value: string): number =>
  new TextEncoder().encode(value).byteLength;

/**
 * yielded's new-password rules (`Password.defaultPasswordPolicy`), checked
 * here so a refusal is a 400 on the field: no lone surrogate, then counted
 * after NFC normalization.
 */
export const Password = Schema.String.check(
  Schema.isNonEmpty(validationMessage("validation_password_required")),
  Schema.isPattern(
    NO_LONE_SURROGATE,
    validationMessage("validation_password_forbidden_character")
  ),
  Schema.makeFilter(
    (value: string) =>
      value === "" ||
      characterCount(value.normalize("NFC")) >= PASSWORD_MIN_LENGTH,
    validationMessage("validation_password_too_short", {
      min: PASSWORD_MIN_LENGTH,
    })
  ),
  Schema.makeFilter(
    (value: string) =>
      characterCount(value.normalize("NFC")) <= PASSWORD_MAX_LENGTH &&
      byteCount(value.normalize("NFC")) <= PASSWORD_MAX_BYTES,
    validationMessage("validation_password_too_long", {
      max: PASSWORD_MAX_LENGTH,
    })
  )
);

// A plain struct, not a class: a client sends it as an object literal.
export const SignUpInput = Schema.Struct({
  displayName: DisplayName,
  email: Email,
  handle: Handle,
  password: Password,
});

export class SignedUpUser extends Schema.Class<
  SignedUpUser,
  { readonly brand: unique symbol }
>("SignedUpUser")({
  displayName: Schema.String,
  email: Schema.String,
  handle: Schema.String,
  id: Schema.String,
}) {}
