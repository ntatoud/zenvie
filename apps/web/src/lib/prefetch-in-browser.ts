import type {
  QueryClient,
  QueryExecuteOptions,
  QueryKey,
} from "@tanstack/react-query";

/**
 * Starts reading `options` without holding the navigation back, so the page's
 * `useQuery` finds the read under way (ADR 0009).
 */
export const prefetchInBrowser = <T, E, Key extends QueryKey>(
  queryClient: QueryClient,
  options: QueryExecuteOptions<T, E, T, T, Key>
) => {
  queryClient.query(options).catch(reportError);
};
