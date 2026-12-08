import { useQuery } from "@tanstack/react-query";
import type { QueryKey, UseQueryOptions } from "@tanstack/react-query";
import { Array as Arr, Option } from "effect";
import type { ReactElement, ReactNode } from "react";

import { matchListQuery, matchQuery, UiState } from "@zenvie/ui-state";

import { RefreshFailedAlert } from "#/modules/app/refresh-failed-alert.tsx";
import { RetryAlert } from "#/modules/app/retry-alert.tsx";
import { useOffline } from "#/modules/offline/connection.ts";
import { NotAvailableOffline } from "#/modules/offline/not-available-offline.tsx";

export interface QueryMessages {
  readonly loadFailed: () => string;
  readonly loading: () => string;
  /** Without it, a failed refresh shows nothing: the content stays as it was. */
  readonly refreshFailed?: () => string;
}

interface LoadingProps {
  readonly isRetrying: boolean;
  readonly offline: boolean;
  readonly messages: QueryMessages;
  readonly onRetry: () => Promise<void>;
  readonly skeleton: ReactNode;
}

interface QueryProps<Fetched, Failure, Loaded, Key extends QueryKey> {
  readonly className?: string;
  readonly messages: QueryMessages;
  readonly options: UseQueryOptions<Fetched, Failure, Loaded, Key>;
  /** Stands in for the content while it loads; give its root `aria-hidden="true"`. */
  readonly skeleton: ReactNode;
}

const loadingCases = ({
  isRetrying,
  messages,
  offline,
  onRetry,
  skeleton,
}: LoadingProps) => ({
  Error: () => (
    <RetryAlert
      isRetrying={isRetrying}
      message={messages.loadFailed()}
      onRetry={async () => {
        await onRetry();
      }}
    />
  ),
  Pending: () =>
    offline ? (
      <NotAvailableOffline isRetrying={isRetrying} onRetry={onRetry} />
    ) : (
      <div className="flex flex-col gap-4">
        <output className="sr-only">{messages.loading()}</output>
        {skeleton}
      </div>
    ),
});

const Refreshed = ({
  children,
  className = "flex flex-1 flex-col gap-4",
  error,
  message,
}: {
  readonly children: ReactElement;
  readonly className: string | undefined;
  readonly error: Option.Option<unknown>;
  readonly message: string | undefined;
}) =>
  message === undefined ? (
    children
  ) : (
    <div className={className}>
      <RefreshFailedAlert error={error} message={message} />
      {children}
    </div>
  );

/** A query's states: its data once loaded, a skeleton until then, a retry when it fails. */
export const QueryStates = <Fetched, Failure, Loaded, Key extends QueryKey>({
  children,
  className,
  messages,
  options,
  skeleton,
}: QueryProps<Fetched, Failure, Loaded, Key> & {
  readonly children: (data: Loaded) => ReactElement;
}) => {
  const query = useQuery(options);
  const offline = useOffline();

  return matchQuery(query, {
    ...loadingCases({
      isRetrying: query.isFetching,
      messages,
      offline,
      onRetry: async () => {
        await query.refetch();
      },
      skeleton,
    }),
    Success: ({ data, refreshError }) => (
      <Refreshed
        className={className}
        error={refreshError}
        message={messages.refreshFailed?.()}
      >
        {children(data)}
      </Refreshed>
    ),
  });
};

/** `QueryStates` for a list: `empty` without an item, `children` given at least one. */
export const ListQueryStates = <Fetched, Failure, Item, Key extends QueryKey>({
  children,
  className,
  empty,
  messages,
  options,
  skeleton,
}: QueryProps<Fetched, Failure, readonly Item[], Key> & {
  readonly children: (items: Arr.NonEmptyReadonlyArray<Item>) => ReactElement;
  readonly empty: ReactElement;
}) => {
  const query = useQuery(options);
  const offline = useOffline();

  const refreshed = (
    content: ReactElement,
    refreshError: Option.Option<Failure>
  ) => (
    <Refreshed
      className={className}
      error={refreshError}
      message={messages.refreshFailed?.()}
    >
      {content}
    </Refreshed>
  );

  return matchListQuery(query, {
    ...loadingCases({
      isRetrying: query.isFetching,
      messages,
      offline,
      onRetry: async () => {
        await query.refetch();
      },
      skeleton,
    }),
    Empty: ({ refreshError }) => refreshed(empty, refreshError),
    Success: ({ data, refreshError }) =>
      refreshed(children(data), refreshError),
  });
};

export interface LiveRead<Data> {
  readonly data: Data;
  readonly isLoadingError: boolean;
  readonly isReady: boolean;
  readonly isSyncError: boolean;
}

interface LiveProps<Data> {
  readonly className?: string;
  readonly messages: QueryMessages;
  /** Reads the collection again, after a first read that failed. */
  readonly onRetry: () => Promise<void>;
  readonly read: LiveRead<Data>;
  /** Stands in for the content while it loads; give its root `aria-hidden="true"`. */
  readonly skeleton: ReactNode;
}

const liveState = <Data,>(read: LiveRead<Data>) => {
  if (read.isLoadingError) {
    return UiState.error(true);
  }

  if (!read.isReady) {
    return UiState.pending();
  }

  return UiState.success(
    read.data,
    read.isSyncError ? Option.some(true) : Option.none()
  );
};

/** `QueryStates` for a live query over a collection: a failed refresh keeps the rows on screen. */
export const LiveStates = <Data,>({
  children,
  ...props
}: LiveProps<Data> & {
  readonly children: (data: Data) => ReactElement;
}) => {
  const offline = useOffline();

  return UiState.match(liveState(props.read), {
    ...loadingCases({ ...props, isRetrying: false, offline }),
    Success: ({ data, refreshError }) => (
      <Refreshed
        className={props.className}
        error={refreshError}
        message={props.messages.refreshFailed?.()}
      >
        {children(data)}
      </Refreshed>
    ),
  });
};

export const LiveListStates = <Item,>({
  children,
  empty,
  ...props
}: LiveProps<readonly Item[]> & {
  readonly children: (items: Arr.NonEmptyReadonlyArray<Item>) => ReactElement;
  readonly empty: ReactElement;
}) => (
  <LiveStates {...props}>
    {(items) => (Arr.isReadonlyArrayNonEmpty(items) ? children(items) : empty)}
  </LiveStates>
);
