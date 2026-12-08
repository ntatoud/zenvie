import {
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
  unreachable: boolean;
}

const reaches = new WeakMap<QueryClient, Reach>();

const outcomeOf = (event: MutationCacheNotifyEvent | QueryCacheNotifyEvent) => {
  if (event.type !== "updated") {
    return "none";
  }

  const { action } = event;

  if (action.type === "failed" || action.type === "error") {
    return isUnreachable(action.error) ? "unreachable" : "none";
  }

  const manual = "manual" in action && action.manual === true;

  return action.type === "success" && !manual ? "reached" : "none";
};

const watch = (queryClient: QueryClient) => {
  const reach: Reach = { listeners: new Set(), unreachable: false };

  const set = (unreachable: boolean) => {
    if (reach.unreachable !== unreachable) {
      reach.unreachable = unreachable;

      for (const listener of reach.listeners) {
        listener();
      }
    }
  };

  const onEvent = (event: MutationCacheNotifyEvent | QueryCacheNotifyEvent) => {
    const outcome = outcomeOf(event);

    if (outcome !== "none") {
      set(outcome === "unreachable");
    }
  };

  const readAgain = () => {
    if (
      reach.unreachable &&
      focusManager.isFocused() &&
      onlineManager.isOnline()
    ) {
      queryClient.refetchQueries({ type: "active" }).catch(reportError);
    }
  };

  queryClient.getQueryCache().subscribe(onEvent);
  queryClient.getMutationCache().subscribe(onEvent);
  focusManager.subscribe(readAgain);
  onlineManager.subscribe(readAgain);

  return reach;
};

const reachOf = (queryClient: QueryClient) => {
  const known = reaches.get(queryClient);

  if (known !== undefined) {
    return known;
  }

  const reach = watch(queryClient);
  reaches.set(queryClient, reach);

  return reach;
};

/**
 * Whether the API is out of reach: the device has no network, or the last
 * request failed before any answer. It turns back once a request is answered,
 * read again when the app comes back to the foreground or the network returns.
 */
export const useOffline = () => {
  const reach = reachOf(useQueryClient());

  const subscribe = (listener: () => void) => {
    reach.listeners.add(listener);
    const stopOnline = onlineManager.subscribe(listener);

    return () => {
      reach.listeners.delete(listener);
      stopOnline();
    };
  };

  return useSyncExternalStore(
    subscribe,
    () => reach.unreachable || !onlineManager.isOnline(),
    () => false
  );
};
