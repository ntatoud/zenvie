import { Schema, SchemaTransformation } from "effect";

import { validationMessage } from "#/validation-message.ts";
import type {
  ValidationKey,
  ValidationMessages,
} from "#/validation-message.ts";

type PlainKey = {
  readonly [Key in ValidationKey]: ValidationMessages[Key] extends undefined
    ? Key
    : never;
}[ValidationKey];

type MaxKey = {
  readonly [Key in ValidationKey]: ValidationMessages[Key] extends {
    readonly max: number;
  }
    ? Key
    : never;
}[ValidationKey];

/** The messages a name fails with, by their key. */
interface NameMessages {
  readonly required: PlainKey;
  readonly tooLong: MaxKey;
  readonly forbiddenCharacter: PlainKey;
}

/**
 * A name a User gives to one of their things: trimmed, 1 to `maxLength`
 * characters, failing with `messages`.
 */
export const nameOf = (maxLength: number, messages: NameMessages) =>
  Schema.String.pipe(Schema.decode(SchemaTransformation.trim())).check(
    Schema.isNonEmpty(validationMessage(messages.required)),
    Schema.isMaxLength(
      maxLength,
      validationMessage(messages.tooLong, { max: maxLength })
    ),
    // WARNING: Postgres refuses a NUL in text, so refuse it here or the API answers 500, not 400.
    Schema.makeFilter(
      (value: string) => !value.includes("\u0000"),
      validationMessage(messages.forbiddenCharacter)
    )
  );
