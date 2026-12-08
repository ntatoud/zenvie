import { RiCircleLine } from "@remixicon/react";

import type { Circle } from "@zenvie/contracts/circles/circle";
import { m } from "@zenvie/i18n/messages";
import { ListCard } from "@zenvie/ui/list-card";
import { useResponsiveDialogController } from "@zenvie/ui/responsive-dialog";
import { Skeleton } from "@zenvie/ui/skeleton";

import { EmptyState } from "#/modules/app/empty-state.tsx";
import { LiveListStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { CircleFriendsDialog } from "#/modules/circles/circle-friends-dialog.tsx";
import { CircleMenu } from "#/modules/circles/circle-menu.tsx";
import { useMyCircles } from "#/modules/circles/circles-collection.ts";
import { friendCount } from "#/modules/circles/friend-count.ts";
import { NewCircleButton } from "#/modules/circles/new-circle-button.tsx";
import { OnlineOnly } from "#/modules/offline/online-only.tsx";

const MESSAGES = {
  loadFailed: m.circles_load_failed,
  loading: m.circles_loading,
  refreshFailed: m.circles_refresh_failed,
} satisfies QueryMessages;

const CircleRow = ({
  circle,
  unsaved,
}: {
  readonly circle: Circle;
  readonly unsaved: boolean;
}) => {
  const friends = useResponsiveDialogController();

  return (
    <li className="flex items-center gap-1 py-1 pr-2 pl-1">
      <OnlineOnly className="grid min-w-0 flex-1">
        {(offline) => (
          <button
            className="hover:bg-muted dark:hover:bg-muted/50 focus-visible:ring-ring/50 flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 rounded-xl border border-transparent px-3 py-1.5 text-left transition-colors outline-none select-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-50"
            disabled={offline || unsaved}
            onClick={() => {
              void friends.open();
            }}
            type="button"
          >
            <span className="w-full truncate text-sm font-medium">
              {circle.name}
            </span>
            <span className="text-muted-foreground text-xs font-normal">
              {friendCount(circle.friendCount)}
            </span>
          </button>
        )}
      </OnlineOnly>
      <CircleMenu circle={circle} disabled={unsaved} />
      <CircleFriendsDialog circle={circle} controller={friends} />
    </li>
  );
};

const NoCircles = () => (
  <EmptyState
    action={<NewCircleButton />}
    description={m.circles_empty_description()}
    icon={<RiCircleLine aria-hidden />}
    title={m.circles_empty_title()}
  />
);

const SKELETON_ROWS = [0, 1] as const;

const CirclesSkeleton = () => (
  <div aria-hidden="true" className="flex flex-col gap-px">
    {SKELETON_ROWS.map((row) => (
      <Skeleton className="h-14 rounded-2xl" key={row} />
    ))}
  </div>
);

export const CirclesList = () => {
  const { onRetry, unsaved, read } = useMyCircles();

  return (
    <LiveListStates
      empty={<NoCircles />}
      messages={MESSAGES}
      onRetry={onRetry}
      read={read}
      skeleton={<CirclesSkeleton />}
    >
      {(circles) => (
        <ListCard aria-label={m.circles_title()}>
          {circles.map((circle) => (
            <CircleRow
              circle={circle}
              key={circle.id}
              unsaved={unsaved.has(circle.id)}
            />
          ))}
        </ListCard>
      )}
    </LiveListStates>
  );
};
