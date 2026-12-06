import { useQuery } from "@tanstack/react-query";
import { Effect } from "effect";

import type { Circle } from "@zenvie/contracts/circles/circle";
import { failSubmit } from "@zenvie/form";
import { m } from "@zenvie/i18n/messages";
import { UiState } from "@zenvie/ui-state";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@zenvie/ui/responsive-dialog";
import type { ResponsiveDialogController } from "@zenvie/ui/responsive-dialog";
import { toast } from "@zenvie/ui/toast";

import { api } from "#/lib/api.ts";
import { MembershipsBody } from "#/modules/circles/memberships-dialog.tsx";
import type { MembershipsLoaded } from "#/modules/circles/memberships-dialog.tsx";
import { useSaveMemberships } from "#/modules/circles/save-memberships.ts";
import { friendOption } from "#/modules/friends/friend-option.tsx";

const useMembers = (circle: Circle) => {
  const friends = useQuery(api.friends.list.queryOptions());

  const members = useQuery(
    api.circles.friends.queryOptions({ input: { params: { id: circle.id } } })
  );

  const retry = async () => {
    await Promise.all([friends.refetch(), members.refetch()]);
  };

  const state = (() => {
    if (friends.isLoadingError || members.isLoadingError) {
      return UiState.error<unknown, MembershipsLoaded>(
        friends.error ?? members.error
      );
    }

    if (friends.data === undefined || members.data === undefined) {
      return UiState.pending<MembershipsLoaded, unknown>();
    }

    if (friends.data.length === 0) {
      return UiState.empty<unknown, MembershipsLoaded>();
    }

    return UiState.success<MembershipsLoaded, unknown>({
      options: friends.data.map((friend) =>
        friendOption(friend, friend.handle)
      ),
      ticked: members.data.map(({ handle }) => handle),
    });
  })();

  return {
    isFetching: friends.isFetching || members.isFetching,
    retry,
    state,
  };
};

// Mounted only while the dialog is open: each opening reads who is in it.
const CircleFriendsBody = ({
  circle,
  controller,
}: {
  readonly circle: Circle;
  readonly controller: ResponsiveDialogController;
}) => {
  const query = useMembers(circle);

  const saveMemberships = useSaveMemberships(
    (handle) => ({ handle, id: circle.id }),
    { friendMayBeGone: true }
  );

  const { name } = circle;

  const save = async (before: readonly string[], wanted: readonly string[]) => {
    // A Circle deleted elsewhere is no failure to retry: the dialog closes.
    const outcome = await Effect.runPromise(
      saveMemberships(before, wanted).pipe(
        Effect.as("saved" as const),
        Effect.catchTags(
          { CircleNotFound: () => Effect.succeed("gone" as const) },
          failSubmit(m.circles_members_failed({ name }))
        )
      )
    );

    if (outcome === "gone") {
      toast.error(m.circles_gone());
    } else {
      toast.success(m.circles_members_saved({ name }));
    }
  };

  return (
    <MembershipsBody
      controller={controller}
      query={query}
      save={save}
      words={{
        empty: m.circles_members_empty(),
        label: m.friends_title(),
        loadFailed: m.circles_members_load_failed({ name }),
        loading: m.circles_members_loading({ name }),
        submit: m.circles_members_save(),
      }}
    />
  );
};

export const CircleFriendsDialog = ({
  circle,
  controller,
}: {
  readonly circle: Circle;
  readonly controller: ResponsiveDialogController;
}) => (
  <ResponsiveDialog controller={controller}>
    <ResponsiveDialogContent>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>{circle.name}</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {m.circles_members_description({ name: circle.name })}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <CircleFriendsBody circle={circle} controller={controller} />
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
