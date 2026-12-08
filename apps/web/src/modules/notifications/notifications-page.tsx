import {
  RiCheckDoubleLine,
  RiDeleteBinLine,
  RiMoreLine,
  RiNotification3Line,
} from "@remixicon/react";
import { DateTime } from "effect";
import { useId } from "react";

import type { Notification } from "@zenvie/contracts/notifications/notification";
import { m } from "@zenvie/i18n/messages";
import { buttonVariants } from "@zenvie/ui/button";
import { ListCard } from "@zenvie/ui/list-card";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@zenvie/ui/menu";
import { Skeleton } from "@zenvie/ui/skeleton";

import { EmptyState } from "#/modules/app/empty-state.tsx";
import { ListSkeleton } from "#/modules/app/list-skeleton.tsx";
import { PageHeader } from "#/modules/app/page-header.tsx";
import { LiveListStates } from "#/modules/app/query-states.tsx";
import type { QueryMessages } from "#/modules/app/query-states.tsx";
import { useNotificationChanges } from "#/modules/notifications/notification-changes.ts";
import { groupByAge } from "#/modules/notifications/notification-groups.ts";
import type { Age } from "#/modules/notifications/notification-groups.ts";
import { NotificationItem } from "#/modules/notifications/notification-item.tsx";
import { useNotifications } from "#/modules/notifications/notifications.ts";
import { OnlineOnly } from "#/modules/offline/online-only.tsx";
import { WriteButton } from "#/modules/offline/write-button.tsx";

const MESSAGES = {
  loadFailed: m.notifications_load_failed,
  loading: m.notifications_loading,
  refreshFailed: m.notifications_refresh_failed,
} satisfies QueryMessages;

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
  const { markRead, remove } = useNotificationChanges();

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
              void remove(notification.id);
            }}
            onOpen={() => {
              if (!notification.read) {
                void markRead(notification.id);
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
  now,
}: {
  readonly notifications: readonly (typeof Notification.Type)[];
  readonly now: Date;
}) => (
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

const Actions = ({
  notifications,
}: {
  readonly notifications: readonly (typeof Notification.Type)[];
}) => {
  const { markAllRead, removeRead } = useNotificationChanges();
  const noneUnread = notifications.every(({ read }) => read);
  const noneRead = !notifications.some(({ read }) => read);

  return (
    <>
      <div className="flex gap-2 max-sm:hidden">
        <WriteButton
          disabled={noneUnread}
          onClick={() => {
            void markAllRead();
          }}
          size="sm"
          variant="outline"
        >
          <RiCheckDoubleLine aria-hidden />
          {m.notifications_mark_all_read()}
        </WriteButton>
        <WriteButton
          disabled={noneRead}
          onClick={() => {
            void removeRead();
          }}
          size="sm"
          variant="outline"
        >
          <RiDeleteBinLine aria-hidden />
          {m.notifications_delete_all_read()}
        </WriteButton>
      </div>
      <Menu>
        <OnlineOnly>
          {(disabled) => (
            <MenuTrigger
              render={
                <button
                  aria-label={m.notifications_actions()}
                  className={buttonVariants({
                    className: "-mr-2.5 sm:hidden",
                    size: "icon",
                    variant: "ghost",
                  })}
                  disabled={disabled}
                  type="button"
                />
              }
            >
              <RiMoreLine aria-hidden />
            </MenuTrigger>
          )}
        </OnlineOnly>
        <MenuContent align="end">
          <MenuItem
            disabled={noneUnread}
            onSelect={() => {
              void markAllRead();
            }}
          >
            <RiCheckDoubleLine aria-hidden />
            {m.notifications_mark_all_read()}
          </MenuItem>
          <MenuItem
            destructive
            disabled={noneRead}
            onSelect={() => {
              void removeRead();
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

export const NotificationsPage = () => {
  const { onRetry, read, readAt } = useNotifications();

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader
        action={<Actions notifications={read.data} />}
        title={m.notifications_title()}
      />
      <LiveListStates
        empty={<NoNotifications />}
        messages={MESSAGES}
        onRetry={onRetry}
        read={read}
        skeleton={<NotificationsSkeleton />}
      >
        {(notifications) => (
          <NotificationList notifications={notifications} now={readAt} />
        )}
      </LiveListStates>
    </div>
  );
};
