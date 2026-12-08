import { onlineManager, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, onTestFinished } from "vite-plus/test";

import { stubApi, unreachable } from "#/lib/test-utils.tsx";
import { renewSessionWhenDue } from "#/modules/auth/renew-session.ts";

describe(renewSessionWhenDue, () => {
  it("asks the server to renew the Session", async () => {
    const sent = stubApi(() => ({ body: {}, status: 200 }));

    await renewSessionWhenDue(new QueryClient());

    expect(sent).toMatchObject([
      { method: "POST", path: "/api/auth/renewSession" },
    ]);
  });

  it.each([
    ["too early", "SessionRenewalTooEarly"],
    ["for a visitor", "AuthenticationRequired"],
  ])("settles when the server refuses %s", async (_, tag) => {
    stubApi(() => ({
      body: { _tag: "Failure", error: { _tag: tag } },
      status: 400,
    }));

    await expect(
      renewSessionWhenDue(new QueryClient())
    ).resolves.toBeUndefined();
  });

  it("settles with no network, rather than waiting for it", async () => {
    onlineManager.setOnline(false);
    onTestFinished(() => {
      onlineManager.setOnline(true);
    });
    stubApi(() => unreachable);

    await expect(
      renewSessionWhenDue(new QueryClient())
    ).resolves.toBeUndefined();
  });

  it("settles when the network is down", async () => {
    stubApi(() => ({ status: 503 }));

    await expect(
      renewSessionWhenDue(new QueryClient())
    ).resolves.toBeUndefined();
  });
});
