import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { withFieldGroup } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import { UiState } from "@zenvie/ui-state";
import { Skeleton } from "@zenvie/ui/skeleton";

import { api } from "#/lib/api.ts";
import { RetryAlert } from "#/modules/app/retry-alert.tsx";
import { circleOption } from "#/modules/circles/circle-option.ts";
import { friendOption } from "#/modules/friends/friend-option.tsx";
import { ALL_FRIENDS_DRAFT } from "#/modules/wishlists/audience-draft.ts";

// Called at render time: the Language is per request on the server.
const kindOptions = () => [
  { label: m.wishlists_audience_all_friends(), value: "all-friends" },
  { label: m.wishlists_audience_only_me(), value: "only-me" },
  { label: m.wishlists_audience_some(), value: "some" },
];

interface Choices {
  readonly circles: readonly ReturnType<typeof circleOption>[];
  readonly friends: readonly ReturnType<typeof friendOption>[];
}

const useChoices = () => {
  const circles = useQuery(api.circles.list.queryOptions());
  const friends = useQuery(api.friends.list.queryOptions());

  const retry = async () => {
    await Promise.all([circles.refetch(), friends.refetch()]);
  };

  const state = (() => {
    if (circles.isLoadingError || friends.isLoadingError) {
      return UiState.error<unknown, Choices>(circles.error ?? friends.error);
    }

    if (circles.data === undefined || friends.data === undefined) {
      return UiState.pending<Choices, unknown>();
    }

    if (circles.data.length + friends.data.length === 0) {
      return UiState.empty<unknown, Choices>();
    }

    return UiState.success<Choices, unknown>({
      circles: circles.data.map(circleOption),
      friends: friends.data.map((friend) => friendOption(friend, friend.id)),
    });
  })();

  return { isFetching: circles.isFetching || friends.isFetching, retry, state };
};

// Mounted only while Some is chosen: All Friends and Only me read nothing.
const SomeChoices = ({
  children,
}: {
  readonly children: (choices: Choices) => ReactElement;
}) => {
  const { isFetching, retry, state } = useChoices();

  return UiState.match(state, {
    Empty: () => (
      <p className="text-muted-foreground text-sm">
        {m.wishlists_audience_nobody()}
      </p>
    ),
    Error: () => (
      <RetryAlert
        isRetrying={isFetching}
        message={m.wishlists_audience_load_failed()}
        onRetry={retry}
      />
    ),
    Pending: () => (
      <>
        <output className="sr-only">{m.wishlists_audience_loading()}</output>
        <Skeleton aria-hidden="true" className="h-20 rounded-2xl" />
      </>
    ),
    Success: ({ data }) => children(data),
  });
};

/**
 * Who sees the Wishlist: All Friends, Only me, or Some, which lists the
 * User's Circles and Friends to tick. A form puts it under one of its fields,
 * holding an `AudienceDraft`, and refuses an empty Some with `namesSomebody`.
 */
export const AudienceFields = withFieldGroup({
  defaultValues: ALL_FRIENDS_DRAFT,
  render: function render({ group }) {
    return (
      <>
        <group.AppField name="kind">
          {(field) => (
            <field.Root>
              <field.Label>{m.wishlists_audience_label()}</field.Label>
              <field.Select options={kindOptions()} />
            </field.Root>
          )}
        </group.AppField>
        <group.Subscribe selector={(state) => state.values.kind === "some"}>
          {(isSome) =>
            isSome ? (
              <SomeChoices>
                {({ circles, friends }) => (
                  <>
                    {circles.length === 0 ? null : (
                      <group.AppField name="circleIds">
                        {(field) => (
                          <field.Root>
                            <field.Label>{m.circles_title()}</field.Label>
                            <field.Checkboxes options={circles} />
                          </field.Root>
                        )}
                      </group.AppField>
                    )}
                    {friends.length === 0 ? null : (
                      <group.AppField name="friendIds">
                        {(field) => (
                          <field.Root>
                            <field.Label>{m.friends_title()}</field.Label>
                            <field.Checkboxes options={friends} />
                          </field.Root>
                        )}
                      </group.AppField>
                    )}
                  </>
                )}
              </SomeChoices>
            ) : null
          }
        </group.Subscribe>
      </>
    );
  },
});
