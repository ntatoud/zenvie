import {
  CancelledError,
  focusManager,
  onlineManager,
  useQueryClient,
} from "@tanstack/react-query";
import type {
  MutationCacheNotifyEvent,
  QueryCacheNotifyEvent,
  QueryClient,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { useSyncExternalStore } from "react";

const isUnreachable = Schema.is(
  Schema.Struct({
    _tag: Schema.Literal("HttpClientError"),
    reason: Schema.Struct({ _tag: Schema.Literal("TransportError") }),
  })
);

interface Reach {
  readonly listeners: Set<() => void>;
  stopManagers: (() => void) | undefined;
  unreachable: boolean;
  watchingCaches: boolean;
}

const reaches = new WeakMap<QueryClient, Reach>();

const outcomeOf = (event: MutationCacheNotifyEvent | QueryCacheNotifyEvent) => {
  if (event.type !== "updated") {
    return "none";
  }

  const { action } = event;

  if (action.type === "failed" || action.type === "error") {
    if (action.error instanceof CancelledError) {
      return "none";
    }

    return isUnreachable(action.error) ? "unreachable" : "reached";
  }

  const manual = "manual" in action && action.manual === true;

  return action.type === "success" && !manual ? "reached" : "none";
};

const reachOf = (queryClient: QueryClient) => {
  const known = reaches.get(queryClient);

  if (known !== undefined) {
    return known;
  }

  const reach: Reach = {
    listeners: new Set(),
    stopManagers: undefined,
    unreachable: false,
    watchingCaches: false,
  };

  reaches.set(queryClient, reach);

  return reach;
};

const notify = (reach: Reach) => {
  for (const listener of reach.listeners) {
    listener();
  }
};

const watchCaches = (queryClient: QueryClient, reach: Reach) => {
  const onEvent = (event: MutationCacheNotifyEvent | QueryCacheNotifyEvent) => {
    const outcome = outcomeOf(event);
    const unreachable = outcome === "unreachable";

    if (outcome !== "none" && reach.unreachable !== unreachable) {
      reach.unreachable = unreachable;
      notify(reach);
    }
  };

  queryClient.getQueryCache().subscribe(onEvent);
  queryClient.getMutationCache().subscribe(onEvent);
  reach.watchingCaches = true;
};

const watchManagers = (queryClient: QueryClient, reach: Reach) => {
  const onChange = () => {
    if (
      reach.unreachable &&
      focusManager.isFocused() &&
      onlineManager.isOnline()
    ) {
      queryClient.refetchQueries({ type: "active" }).catch(reportError);
    }

    notify(reach);
  };

  const stopFocus = focusManager.subscribe(onChange);
  const stopOnline = onlineManager.subscribe(onChange);

  return () => {
    stopFocus();
    stopOnline();
  };
};

const subscribeTo = (queryClient: QueryClient, listener: () => void) => {
  const reach = reachOf(queryClient);

  if (!reach.watchingCaches) {
    watchCaches(queryClient, reach);
  }

  reach.listeners.add(listener);
  reach.stopManagers ??= watchManagers(queryClient, reach);

  return () => {
    reach.listeners.delete(listener);

    if (reach.listeners.size === 0) {
      reach.stopManagers?.();
      reach.stopManagers = undefined;
    }
  };
};

const isOffline = (queryClient: QueryClient) =>
  reachOf(queryClient).unreachable || !onlineManager.isOnline();

/**
 * Whether the API is out of reach: the device has no network, or the last
 * request failed before any answer. It turns back once a request is answered,
 * read again when the app comes back to the foreground or the network returns.
 */
export const useOffline = () => {
  const queryClient = useQueryClient();

  return useSyncExternalStore(
    (listener) => subscribeTo(queryClient, listener),
    () => isOffline(queryClient),
    () => false
  );
};
