import { useQueries } from "@tanstack/react-query";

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
import { circleOption } from "#/modules/circles/circle-option.ts";
import { useSavedCircles } from "#/modules/circles/circles-collection.ts";
import { MembershipsBody } from "#/modules/circles/memberships-dialog.tsx";
import type { MembershipsLoaded } from "#/modules/circles/memberships-dialog.tsx";
import { useSaveMemberships } from "#/modules/circles/save-memberships.ts";
import type { NamedFriend } from "#/modules/friends/named-friend.ts";

const useMemberships = (handle: string) => {
  const circles = useSavedCircles();

  const members = useQueries({
    queries: circles.read.data.map((circle) =>
      api.circles.friends.queryOptions({ input: { params: { id: circle.id } } })
    ),
  });

  const retry = async () => {
    await Promise.all([
      circles.onRetry(),
      ...members.map(async (query) => await query.refetch()),
    ]);
  };

  const isFetching = members.some((query) => query.isFetching);

  const state = (() => {
    if (circles.read.isLoadingError || members.some((q) => q.isLoadingError)) {
      return UiState.error(true);
    }

    if (!circles.read.isReady || members.some((q) => q.isPending)) {
      return UiState.pending();
    }

    if (circles.read.data.length === 0) {
      return UiState.empty();
    }

    const ticked = circles.read.data.flatMap((circle, index) =>
      members[index]?.data?.some((friend) => friend.handle === handle) === true
        ? [circle.id]
        : []
    );

    return UiState.success<MembershipsLoaded, unknown>({
      options: circles.read.data.map(circleOption),
      ticked,
    });
  })();

  return { isFetching, retry, state };
};

const FriendCirclesBody = ({
  controller,
  friend,
}: {
  readonly controller: ResponsiveDialogController;
  readonly friend: NamedFriend;
}) => {
  const query = useMemberships(friend.handle);

  const saveMemberships = useSaveMemberships((id) => ({
    handle: friend.handle,
    id,
  }));

  const name = friend.displayName;

  const save = async (before: readonly string[], wanted: readonly string[]) => {
    await saveMemberships(before, wanted, {
      failed: () => m.friends_circles_failed({ name }),
      saved: m.friends_circles_saved({ name }),
    });
  };

  return (
    <MembershipsBody
      controller={controller}
      query={query}
      save={save}
      words={{
        empty: m.friends_circles_none(),
        label: m.circles_title(),
        loadFailed: m.circles_load_failed(),
        loading: m.circles_loading(),
        submit: m.friends_circles_save(),
      }}
    />
  );
};

export const FriendCirclesDialog = ({
  controller,
  friend,
}: {
  readonly controller: ResponsiveDialogController;
  readonly friend: NamedFriend;
}) => (
  <ResponsiveDialog controller={controller}>
    <ResponsiveDialogContent>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>
          {m.friends_circles_title({ name: friend.displayName })}
        </ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {m.friends_circles_description({ name: friend.displayName })}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <FriendCirclesBody controller={controller} friend={friend} />
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
