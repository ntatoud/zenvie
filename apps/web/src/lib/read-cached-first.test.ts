import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vite-plus/test";

import { readCachedFirst } from "#/lib/read-cached-first.ts";

const readUncached = async (queryFn: () => Promise<string>) =>
  await readCachedFirst(
    new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    { queryFn, queryKey: ["flags"], staleTime: 60_000 },
    "fallback"
  );

describe("reading cached first, with nothing cached", () => {
  it("waits for the read", async () => {
    await expect(
      readUncached(async () => await Promise.resolve("read"))
    ).resolves.toBe("read");
  });

  it("answers the fallback when the read fails, rather than failing", async () => {
    await expect(
      readUncached(async () => await Promise.reject(new Error("down")))
    ).resolves.toBe("fallback");
  });
});
