import type {
  QueryClient,
  QueryExecuteOptions,
  QueryKey,
} from "@tanstack/react-query";

/**
 * Never fails. In the browser it never waits: it answers the cached data, or
 * `fallback`, and reads again in the background when stale or missing. The
 * server's query cache is new per request, so there it waits for the read.
 */
export const readWithoutWaiting = async <T, Key extends QueryKey>(
  queryClient: QueryClient,
  options: QueryExecuteOptions<T, Error, T, T, Key>,
  fallback: T
): Promise<T> => {
  const read = queryClient.query(options);

  if (!import.meta.env.SSR) {
    read.catch(reportError);

    return queryClient.getQueryData<T>(options.queryKey) ?? fallback;
  }

  return await read.catch(() => fallback);
};
