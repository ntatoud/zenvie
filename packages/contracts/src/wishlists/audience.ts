import { Schema } from "effect";

import { validationMessage } from "#/validation-message.ts";

const Id = Schema.String.check(Schema.isUUID());

export const AudienceKind = Schema.Literals(["all-friends", "only-me", "some"]);

export const AllFriends = Schema.Struct({
  kind: AudienceKind.pick(["all-friends"]),
});

/** Only the Owner sees the Wishlist. */
export const OnlyMe = Schema.Struct({ kind: AudienceKind.pick(["only-me"]) });

const someFields = {
  circleIds: Schema.Array(Id),
  friendIds: Schema.Array(Id),
  kind: AudienceKind.pick(["some"]),
};

/**
 * The Friends in at least one of `circleIds`, the Owner's Circles, and the
 * Friends `friendIds` names see the Wishlist. Names at least one of either.
 */
export const Some = Schema.Struct(someFields).check(
  Schema.makeFilter(
    ({ circleIds, friendIds }) => circleIds.length + friendIds.length > 0,
    validationMessage("validation_audience_empty")
  )
);

// Plain structs, not classes: a client sends them as object literals.
export const Audience = Schema.Union([AllFriends, OnlyMe, Some]);

export const SetAudience = Schema.Struct({ audience: Audience });

/**
 * A Some as its Owner reads it: also `friendCount`, how many Friends see the
 * Wishlist, each once, though one be named and in a named Circle too.
 */
const OwnedSome = Schema.Struct({
  ...someFields,
  friendCount: Schema.Int,
});

export const OwnedAudience = Schema.Union([AllFriends, OnlyMe, OwnedSome]);
