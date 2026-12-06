import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vite-plus/test";

import { readWithoutWaiting } from "#/lib/read-without-waiting.ts";

// Node runs this file as the server: `import.meta.env.SSR` is true. The
// browser's side is in `read-without-waiting.test.tsx`.
const readOnServer = async (queryFn: () => Promise<string>) =>
  await readWithoutWaiting(
    new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    { queryFn, queryKey: ["flags"], staleTime: 60_000 },
    "fallback"
  );

describe("reading without waiting, on the server", () => {
  it("waits for the read", async () => {
    await expect(
      readOnServer(async () => await Promise.resolve("read"))
    ).resolves.toBe("read");
  });

  it("answers the fallback when the read fails, rather than failing", async () => {
    await expect(
      readOnServer(async () => await Promise.reject(new Error("down")))
    ).resolves.toBe("fallback");
  });
});
