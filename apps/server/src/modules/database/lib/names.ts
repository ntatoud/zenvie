import { String } from "effect";

export const nameTransforms = {
  transformQueryNames: String.camelToSnake,
  transformResultNames: String.snakeToCamel,
};
