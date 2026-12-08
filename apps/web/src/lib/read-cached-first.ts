import { onlineManager } from "@tanstack/react-query";
import type {
  QueryClient,
  QueryExecuteOptions,
  QueryKey,
} from "@tanstack/react-query";

/**
 * Never fails. With data cached, it answers it at once and reads again in the
 * background when stale. With nothing cached (the app's first load), it waits
 * for one try of the read, and answers `fallback` when it fails, or at once
 * with no network.
 */
export const readCachedFirst = async <T, Key extends QueryKey>(
  queryClient: QueryClient,
  options: QueryExecuteOptions<T, Error, T, T, Key>,
  fallback: T
) => {
  const cached = queryClient.getQueryData<T>(options.queryKey);

  if (cached !== undefined || !onlineManager.isOnline()) {
    queryClient.query(options).catch(reportError);

    return cached ?? fallback;
  }

  return await queryClient
    .query({ ...options, retry: false })
    .catch(() => fallback);
};
