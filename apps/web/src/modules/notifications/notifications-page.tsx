import {
  RiCheckDoubleLine,
  RiDeleteBinLine,
  RiMoreLine,
  RiNotification3Line,
} from "@remixicon/react";
import { useQuery } from "@tanstack/react-query";
import { DateTime } from "effect";
import { useId } from "react";

import type { Notification } from "@zenvie/contracts/notifications/notification";
import { m } from "@zenvie/i18n/messages";
import { Button, buttonVariants } from "@zenvie/ui/button";
import { ListCard } from "@zenvie/ui/list-card";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@zenvie/ui/menu";
import { Skeleton } from "@zenvie/ui/skeleton";

import { api } from "#/lib/api.ts";
import { EmptyState } from "#/modules/app/empty-state.tsx";
import { ListSkeleton } from "#/modules/app/list-skeleton.tsx";
import { PageHeader } from "#/modules/app/page-header.tsx";
import { ListQueryStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { groupByAge } from "#/modules/notifications/notification-groups.ts";
import type { Age } from "#/modules/notifications/notification-groups.ts";
import { NotificationItem } from "#/modules/notifications/notification-item.tsx";
import { useNotificationActions } from "#/modules/notifications/use-notification-actions.ts";

const MESSAGES = {
  loadFailed: m.notifications_load_failed,
  loading: m.notifications_loading,
  refreshFailed: m.notifications_refresh_failed,
} satisfies QueryMessages;

const listOptions = api.notifications.list.queryOptions();

const NoNotifications = () => (
  <EmptyState
    description={m.notifications_empty_description()}
    icon={<RiNotification3Line aria-hidden />}
    title={m.notifications_empty_title()}
  />
);

const AGE_HEADINGS = {
  earlier: m.notifications_group_earlier,
  today: m.notifications_group_today,
  week: m.notifications_group_week,
  yesterday: m.notifications_group_yesterday,
} satisfies Record<Age, () => string>;

const NotificationGroup = ({
  age,
  notifications,
  now,
}: {
  readonly age: Age;
  readonly notifications: readonly (typeof Notification.Type)[];
  readonly now: Date;
}) => {
  const headingId = useId();
  const { markRead, remove } = useNotificationActions();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 className="font-heading text-base font-semibold" id={headingId}>
        {AGE_HEADINGS[age]()}
      </h2>
      <ListCard>
        {notifications.map((notification) => (
          <NotificationItem
            key={notification.id}
            notification={notification}
            now={now}
            onDelete={() => {
              remove.mutate({ params: { id: notification.id } });
            }}
            onOpen={() => {
              if (!notification.read) {
                markRead.mutate({ params: { id: notification.id } });
              }
            }}
          />
        ))}
      </ListCard>
    </section>
  );
};

const NotificationList = ({
  notifications,
}: {
  readonly notifications: readonly (typeof Notification.Type)[];
}) => {
  const { dataUpdatedAt } = useQuery(listOptions);
  const now = new Date(dataUpdatedAt);

  return (
    <div className="flex flex-col gap-6">
      {groupByAge(
        notifications,
        ({ updatedAt }) => DateTime.toDate(updatedAt),
        now
      ).map((group) => (
        <NotificationGroup
          age={group.age}
          key={group.age}
          notifications={group.items}
          now={now}
        />
      ))}
    </div>
  );
};

/**
 * Mark all read, and Delete all read, each greyed out with nothing to do: two
 * labelled buttons from `sm`; on a phone, where they would crowd the title,
 * the items of a menu.
 */
const Actions = () => {
  const { data = [] } = useQuery(listOptions);
  const { markAllRead, removeRead } = useNotificationActions();
  const noneUnread = data.every(({ read }) => read);
  const noneRead = !data.some(({ read }) => read);

  return (
    <>
      <div className="flex gap-2 max-sm:hidden">
        <Button
          disabled={noneUnread}
          onClick={() => {
            markAllRead.mutate({});
          }}
          size="sm"
          variant="outline"
        >
          <RiCheckDoubleLine aria-hidden />
          {m.notifications_mark_all_read()}
        </Button>
        <Button
          disabled={noneRead}
          onClick={() => {
            removeRead.mutate({});
          }}
          size="sm"
          variant="outline"
        >
          <RiDeleteBinLine aria-hidden />
          {m.notifications_delete_all_read()}
        </Button>
      </div>
      <Menu>
        <MenuTrigger
          render={
            <button
              aria-label={m.notifications_actions()}
              className={buttonVariants({
                className: "sm:hidden",
                size: "icon",
                variant: "outline",
              })}
              type="button"
            />
          }
        >
          <RiMoreLine aria-hidden />
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem
            disabled={noneUnread}
            onSelect={() => {
              markAllRead.mutate({});
            }}
          >
            <RiCheckDoubleLine aria-hidden />
            {m.notifications_mark_all_read()}
          </MenuItem>
          <MenuItem
            destructive
            disabled={noneRead}
            onSelect={() => {
              removeRead.mutate({});
            }}
          >
            <RiDeleteBinLine aria-hidden />
            {m.notifications_delete_all_read()}
          </MenuItem>
        </MenuContent>
      </Menu>
    </>
  );
};

const SKELETON_ROWS = [0, 1, 2] as const;

const NotificationsSkeleton = () => (
  <ListSkeleton
    rowClassName="flex h-16 items-center gap-3 px-3"
    rows={SKELETON_ROWS}
  >
    <Skeleton className="size-8 rounded-full" />
    <Skeleton className="h-4 w-2/3" />
  </ListSkeleton>
);

export const NotificationsPage = () => (
  <div className="flex flex-1 flex-col gap-6">
    <PageHeader action={<Actions />} title={m.notifications_title()} />
    <ListQueryStates
      empty={<NoNotifications />}
      messages={MESSAGES}
      options={listOptions}
      skeleton={<NotificationsSkeleton />}
    >
      {(notifications) => <NotificationList notifications={notifications} />}
    </ListQueryStates>
  </div>
);
