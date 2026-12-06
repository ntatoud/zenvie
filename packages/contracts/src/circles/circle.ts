import { Schema } from "effect";

import { nameOf } from "#/name.ts";

export const CIRCLE_NAME_MAX_LENGTH = 50;

export const MAX_CIRCLES = 20;

/**
 * The name of a Circle: trimmed, 1 to 50 characters. Unique among its Owner's
 * Circles in any letter case, which the server checks.
 */
export const CircleName = nameOf(CIRCLE_NAME_MAX_LENGTH, {
  forbiddenCharacter: "validation_circle_name_forbidden_character",
  required: "validation_circle_name_required",
  tooLong: "validation_circle_name_too_long",
});

/**
 * One of the caller's Circles, with how many Friends it holds. Only its Owner
 * ever reads it: a Friend never learns which Circles they are in.
 */
export class Circle extends Schema.Class<
  Circle,
  { readonly brand: unique symbol }
>("Circle")({
  createdAt: Schema.DateTimeUtcFromDate,
  friendCount: Schema.Int,
  id: Schema.String,
  name: Schema.String,
}) {}

// A plain struct, not a class: a client sends it as an object literal.
export const CircleInput = Schema.Struct({ name: CircleName });

/** The id of a Circle in a path: a UUID, or 400. */
export const CircleId = Schema.String.check(Schema.isUUID());

/** No Circle of the caller's has this id: another User's, deleted, or none. */
export const CircleNotFound = Schema.TaggedStruct("CircleNotFound", {});

export const CircleNameTaken = Schema.TaggedStruct("CircleNameTaken", {});

export const CircleLimitReached = Schema.TaggedStruct("CircleLimitReached", {});
