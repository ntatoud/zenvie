import type {
  QueryClient,
  QueryExecuteOptions,
  QueryKey,
} from "@tanstack/react-query";

/**
 * The data of `options` for a route's `beforeLoad`, never failing.
 *
 * In the browser it never waits: it answers the cached data, or `fallback`
 * with none, at once, and reads again in the background when that data is
 * stale or missing, for the next call. A failed read keeps the cached data.
 * Nothing waits here on a slow read (a database waking up), so a navigation
 * is never held back.
 *
 * On the server, whose query cache is new on each request, it waits for the
 * read, since the first page needs the real value, and answers `fallback` if
 * it fails.
 */
export const readWithoutWaiting = async <T, Key extends QueryKey>(
  queryClient: QueryClient,
  options: QueryExecuteOptions<T, Error, T, T, Key>,
  fallback: T
): Promise<T> => {
  const read = queryClient.query(options);

  if (!import.meta.env.SSR) {
    read.catch(() => null);

    return queryClient.getQueryData<T>(options.queryKey) ?? fallback;
  }

  try {
    return await read;
  } catch {
    return fallback;
  }
};
