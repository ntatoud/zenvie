import { MutationObserver, QueryClient } from "@tanstack/react-query";
import type { MutationOptions } from "@tanstack/react-query";
import { describe, expect, it } from "vite-plus/test";

import { invalidateOnSuccess, invalidateOnSettled } from "#/lib/invalidate.ts";

const CIRCLES = ["circles"];
const FRIENDS = ["friends"];
const WISHES = ["wishes"];

/** A client holding Circles, Friends and Wishes, none of them stale yet. */
const clientWithData = () => {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });

  for (const key of [CIRCLES, FRIENDS, WISHES]) {
    client.setQueryData(key, "read");
  }

  return client;
};

const succeeds = async () => await Promise.resolve("done");
const fails = async () => await Promise.reject(new Error("refused"));

/** Runs a mutation with `options`, done or failed, and answers what it left stale. */
const staleAfter = async (
  mutationFn: () => Promise<string>,
  options: MutationOptions<string>
) => {
  const client = clientWithData();
  const observer = new MutationObserver(client, { ...options, mutationFn });
  await observer.mutate().catch(() => null);

  return [CIRCLES, FRIENDS, WISHES].filter(
    (key) => client.getQueryState(key)?.isInvalidated === true
  );
};

describe("invalidating after a mutation", () => {
  it("reads the given queries again once it succeeds", async () => {
    await expect(
      staleAfter(succeeds, invalidateOnSuccess(CIRCLES, FRIENDS))
    ).resolves.toStrictEqual([CIRCLES, FRIENDS]);
  });

  it("reads nothing again when it fails", async () => {
    await expect(
      staleAfter(fails, invalidateOnSuccess(CIRCLES, FRIENDS))
    ).resolves.toStrictEqual([]);
  });

  it("reads them again once it settles, done", async () => {
    await expect(
      staleAfter(succeeds, invalidateOnSettled(WISHES))
    ).resolves.toStrictEqual([WISHES]);
  });

  it("reads them again once it settles, failed", async () => {
    await expect(
      staleAfter(fails, invalidateOnSettled(WISHES))
    ).resolves.toStrictEqual([WISHES]);
  });
});
