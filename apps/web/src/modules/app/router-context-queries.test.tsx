import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vite-plus/test";

import { currentUserQueryOptions } from "#/modules/auth/current-user.ts";
import { featureFlagsQueryOptions } from "#/modules/feature-flags/feature-flags.ts";

const AN_HOUR = 60 * 60 * 1000;

describe("the queries read into the router context", () => {
  it("keep the current User with no component observing it", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();

    await queryClient.query({
      ...currentUserQueryOptions,
      queryFn: async () => await Promise.resolve(null),
    });
    vi.advanceTimersByTime(AN_HOUR);
    vi.useRealTimers();

    expect(
      queryClient.getQueryState(currentUserQueryOptions.queryKey)?.status
    ).toBe("success");
  });

  it("keep the Feature flags with no component observing them", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();

    const flags = {
      "christmas-theme": true,
      contributions: false,
      "password-reset": false,
      tour: false,
    };

    await queryClient.query({
      ...featureFlagsQueryOptions,
      queryFn: async () => await Promise.resolve(flags),
    });
    vi.advanceTimersByTime(AN_HOUR);
    vi.useRealTimers();

    expect(queryClient.getQueryData(featureFlagsQueryOptions.queryKey)).toBe(
      flags
    );
  });
});
