import type { QueryClient } from "@tanstack/react-query";

const erasers = new WeakMap<QueryClient, (() => Promise<void>)[]>();

export const onEraseLocalCopy = (
  queryClient: QueryClient,
  erase: () => Promise<void>
) => {
  erasers.set(queryClient, [...(erasers.get(queryClient) ?? []), erase]);
};

/**
 * Erases every collection kept for `queryClient` (ADR 0019), so a page drawn
 * afterwards starts from an empty copy. Each eraser forgets its collection
 * before it awaits anything: a render during the erase already gets a new one.
 */
export const eraseLocalCopy = async (queryClient: QueryClient) => {
  const all = erasers.get(queryClient) ?? [];
  erasers.delete(queryClient);
  await Promise.all(
    all.map(async (erase) => {
      await erase();
    })
  );
};
