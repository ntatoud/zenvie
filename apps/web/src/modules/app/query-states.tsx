import { useQuery } from "@tanstack/react-query";
import type {
  QueryKey,
  QueryObserverResult,
  UseQueryOptions,
} from "@tanstack/react-query";
import type { Array as Arr, Option } from "effect";
import type { ReactElement, ReactNode } from "react";

import { matchListQuery, matchQuery } from "@zenvie/ui-state";

import { RefreshFailedAlert } from "#/modules/app/refresh-failed-alert.tsx";
import { RetryAlert } from "#/modules/app/retry-alert.tsx";
import { SlowLoadingHint } from "#/modules/app/slow-loading-hint.tsx";

export interface QueryMessages {
  readonly loadFailed: () => string;
  readonly loading: () => string;
  /** Without it, a failed refresh shows nothing: the content stays as it was. */
  readonly refreshFailed?: () => string;
}

interface StatesProps<Loaded, Failure> {
  readonly messages: QueryMessages;
  readonly query: QueryObserverResult<Loaded, Failure>;
  readonly skeleton: ReactNode;
}

interface QueryProps<Fetched, Failure, Loaded, Key extends QueryKey> {
  readonly className?: string;
  readonly messages: QueryMessages;
  readonly options: UseQueryOptions<Fetched, Failure, Loaded, Key>;
  /** Stands in for the content while it loads; give its root `aria-hidden="true"`. */
  readonly skeleton: ReactNode;
}

/** The cases every query shares: a retry on Error, a skeleton on Pending. */
const loadingCases = <Loaded, Failure>({
  messages,
  query,
  skeleton,
}: StatesProps<Loaded, Failure>) => ({
  Error: () => (
    <RetryAlert
      isRetrying={query.isFetching}
      message={messages.loadFailed()}
      onRetry={async () => {
        await query.refetch();
      }}
    />
  ),
  Pending: () => (
    <div className="flex flex-col gap-4">
      <output className="sr-only">{messages.loading()}</output>
      <SlowLoadingHint />
      {skeleton}
    </div>
  ),
});

/** `children`, under the alert of a failed refresh when `message` names one. */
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

  return matchQuery(query, {
    ...loadingCases({ messages, query, skeleton }),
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
    ...loadingCases({ messages, query, skeleton }),
    Empty: ({ refreshError }) => refreshed(empty, refreshError),
    Success: ({ data, refreshError }) =>
      refreshed(children(data), refreshError),
  });
};
