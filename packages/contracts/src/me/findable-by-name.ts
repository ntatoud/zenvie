import { Schema } from "effect";

/**
 * The User's Let others find me by name: on, User search finds them by the
 * start of their Handle or display name; off, by their exact Handle alone.
 * A plain struct, not a class: a client sends it as an object literal.
 */
export const FindableByName = Schema.Struct({ findableByName: Schema.Boolean });
