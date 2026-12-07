import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const OwnedBy = Schema.Struct({
  id: Schema.String,
  ownerId: Schema.String,
});

export const deletedNow = () => ({
  deletedAt: new Date(),
  updatedAt: new Date(),
});

export const makeSoftDelete = <E, R>(
  run: (
    owned: typeof OwnedBy.Type
  ) => Effect.Effect<readonly { readonly id: string }[], E, R>
) => {
  const softDelete = SqlSchema.findOneOption({
    Request: OwnedBy,
    Result: Schema.Struct({ id: Schema.String }),
    execute: run,
  });

  return (owned: typeof OwnedBy.Type) => softDelete(owned).pipe(Effect.orDie);
};
