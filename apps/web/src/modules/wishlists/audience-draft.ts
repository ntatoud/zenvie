import { Schema } from "effect";

import { validationMessage } from "@zenvie/contracts/validation-message";
import type {
  Audience,
  OwnedAudience,
} from "@zenvie/contracts/wishlists/audience";
import { AudienceKind } from "@zenvie/contracts/wishlists/audience";

export const AudienceDraft = Schema.Struct({
  circleIds: Schema.Array(Schema.String),
  friendIds: Schema.Array(Schema.String),
  kind: AudienceKind,
});

type AudienceValues = typeof AudienceDraft.Type;

/**
 * Refuses a Some naming nobody. Checked on the whole form, not on `audience`:
 * no field renders `audience` itself, so the form shows the message above its
 * submit button.
 */
export const namesSomebody = Schema.makeFilter(
  ({ audience }: { readonly audience: AudienceValues }) =>
    audience.kind !== "some" ||
    audience.circleIds.length + audience.friendIds.length > 0,
  validationMessage("validation_audience_empty")
);

export const ALL_FRIENDS_DRAFT: AudienceValues = {
  circleIds: [],
  friendIds: [],
  kind: "all-friends",
};

export const draftOf = (audience: typeof OwnedAudience.Type): AudienceValues =>
  audience.kind === "some"
    ? {
        circleIds: audience.circleIds,
        friendIds: audience.friendIds,
        kind: audience.kind,
      }
    : { ...ALL_FRIENDS_DRAFT, ...audience };

export const audienceOf = ({
  circleIds,
  friendIds,
  kind,
}: AudienceValues): typeof Audience.Type =>
  kind === "some" ? { circleIds, friendIds, kind } : { kind };
