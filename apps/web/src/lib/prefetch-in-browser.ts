import type {
  QueryClient,
  QueryExecuteOptions,
  QueryKey,
} from "@tanstack/react-query";

/**
 * Starts reading `options` in the browser without holding the navigation back,
 * so the page's `useQuery` finds the read under way (ADR 0009). No-op on the
 * server: `api` calls `/api` by a relative URL, which only the browser resolves.
 */
export const prefetchInBrowser = <T, E, Key extends QueryKey>(
  queryClient: QueryClient,
  options: QueryExecuteOptions<T, E, T, T, Key>
): void => {
  if (import.meta.env.SSR) {
    return;
  }

  // A failed read shows on the page, which reads it again: report it only.
  queryClient.query(options).catch(reportError);
};
