import { Schema, SchemaTransformation } from "effect";

import { USER_SEARCH_MAX_LENGTH } from "@zenvie/contracts/friends/user-search";

const asText = SchemaTransformation.transform<
  string,
  string | number | boolean
>({
  decode: (value) => String(value).trim().slice(0, USER_SEARCH_MAX_LENGTH),
  encode: (text) => text,
});

const asNoQuery = SchemaTransformation.transform<string, unknown>({
  decode: () => "",
  encode: (text) => text,
});

/**
 * The router parses each search param as JSON: `?q=123` arrives as a number,
 * read as its text, and `?q=null` as `null`, read as no query. The text is
 * trimmed and cut to `USER_SEARCH_MAX_LENGTH`, as the search box would.
 */
export const UserSearchParams = Schema.Struct({
  q: Schema.optionalKey(
    Schema.Union([
      Schema.Union([Schema.String, Schema.Number, Schema.Boolean]).pipe(
        Schema.decodeTo(Schema.String, asText)
      ),
      Schema.Unknown.pipe(Schema.decodeTo(Schema.String, asNoQuery)),
    ])
  ),
});
