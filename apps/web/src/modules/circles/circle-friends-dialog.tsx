import { useQuery } from "@tanstack/react-query";

import type { Circle } from "@zenvie/contracts/circles/circle";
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

import { api } from "#/lib/api.ts";
import { circleRefusal } from "#/modules/circles/circle-refusals.ts";
import { MembershipsBody } from "#/modules/circles/memberships-dialog.tsx";
import type { MembershipsLoaded } from "#/modules/circles/memberships-dialog.tsx";
import { useSaveMemberships } from "#/modules/circles/save-memberships.ts";
import { friendOption } from "#/modules/friends/friend-option.tsx";
import { useMyFriends } from "#/modules/friends/friends-collection.ts";

const useMembers = (circle: Circle) => {
  const friends = useMyFriends();

  const members = useQuery(
    api.circles.friends.queryOptions({ input: { params: { id: circle.id } } })
  );

  const retry = async () => {
    await Promise.all([friends.onRetry(), members.refetch()]);
  };

  const state = (() => {
    if (friends.read.isLoadingError || members.isLoadingError) {
      return UiState.error(members.error);
    }

    if (!friends.read.isReady || members.data === undefined) {
      return UiState.pending();
    }

    if (friends.read.data.length === 0) {
      return UiState.empty();
    }

    return UiState.success<MembershipsLoaded, unknown>({
      options: friends.read.data.map((friend) =>
        friendOption(friend, friend.handle)
      ),
      ticked: members.data.map(({ handle }) => handle),
    });
  })();

  return { isFetching: members.isFetching, retry, state };
};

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
    await saveMemberships(before, wanted, {
      failed: (refusalTag) =>
        (refusalTag === undefined ? undefined : circleRefusal(refusalTag)) ??
        m.circles_members_failed({ name }),
      saved: m.circles_members_saved({ name }),
    });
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
