import type {
  QueryClient,
  QueryExecuteOptions,
  QueryKey,
} from "@tanstack/react-query";

/**
 * Never fails. With data cached, it answers it at once and reads again in the
 * background when stale. With nothing cached (the app's first load), it waits
 * for the read, and answers `fallback` when the read fails.
 */
export const readCachedFirst = async <T, Key extends QueryKey>(
  queryClient: QueryClient,
  options: QueryExecuteOptions<T, Error, T, T, Key>,
  fallback: T
) => {
  const cached = queryClient.getQueryData<T>(options.queryKey);
  const read = queryClient.query(options);

  if (cached !== undefined) {
    read.catch(reportError);

    return cached;
  }

  return await read.catch(() => fallback);
};
