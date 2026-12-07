import { Schema } from "effect";

export const UserSearchParams = Schema.Struct({
  q: Schema.optionalKey(Schema.String),
});

/** The search params that hold `query`: none for an empty one, so the URL stays bare. */
export const userSearchParams = (query: string) => {
  const params: typeof UserSearchParams.Type = query === "" ? {} : { q: query };

  return params;
};
