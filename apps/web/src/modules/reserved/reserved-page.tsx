import { RiBookmarkLine } from "@remixicon/react";

import { m } from "@zenvie/i18n/messages";
import { Skeleton } from "@zenvie/ui/skeleton";

import { api } from "#/lib/api.ts";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { ListSkeleton } from "#/modules/app/list-skeleton.tsx";
import { PageHeader } from "#/modules/app/page-header.tsx";
import { ListQueryStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { ReservedGroup } from "#/modules/reserved/reserved-group.tsx";

const MESSAGES = {
  loadFailed: m.reserved_load_failed,
  loading: m.reserved_loading,
  refreshFailed: m.reserved_refresh_failed,
} satisfies QueryMessages;

const SKELETON_ROWS = [0, 1] as const;

const NothingReserved = () => (
  <EmptyState
    description={m.reserved_empty_description()}
    icon={<RiBookmarkLine aria-hidden />}
    title={m.reserved_empty_title()}
  />
);

const ReservedSkeleton = () => (
  <div aria-hidden="true" className="flex flex-col gap-3">
    <Skeleton className="h-6 w-24 rounded-full" />
    <ListSkeleton
      rowClassName="flex h-20 flex-col justify-center gap-2 p-3"
      rows={SKELETON_ROWS}
    >
      <Skeleton className="h-4 w-2/3 rounded-full" />
      <Skeleton className="h-3 w-1/3 rounded-full" />
    </ListSkeleton>
  </div>
);

export const ReservedPage = () => (
  <div className="flex flex-1 flex-col gap-6">
    <PageHeader title={m.reserved_title()} />
    <ListQueryStates
      empty={<NothingReserved />}
      messages={MESSAGES}
      options={api.wishlists.reserved.queryOptions()}
      skeleton={<ReservedSkeleton />}
    >
      {(groups) => (
        <div className="flex flex-col gap-6">
          {groups.map((group) => (
            <ReservedGroup group={group} key={group.owner.id} />
          ))}
        </div>
      )}
    </ListQueryStates>
  </div>
);
