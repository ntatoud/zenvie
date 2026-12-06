import { describe, expect, it } from "vite-plus/test";

import type { WakingReport } from "@zenvie/contracts/system/waking-report";

import { testApp } from "#/modules/testing/index.ts";

describe("/api", () => {
  const handler = testApp();

  it("GET /api/health returns ok", async () => {
    const response = await handler(new Request("http://localhost/api/health"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "ok" });
  });

  const reportWaking = async (
    body:
      | typeof WakingReport.Encoded
      | { readonly outcome: string; readonly waitedMs: number }
  ) =>
    await handler(
      new Request("http://localhost/api/waking-reports", {
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
        method: "POST",
      })
    );

  it("POST /api/waking-reports takes how a waking page ended", async () => {
    const response = await reportWaking({
      outcome: "timed-out",
      waitedMs: 20_000,
    });

    expect(response.status).toBe(204);
  });

  it("POST /api/waking-reports refuses an outcome it does not know", async () => {
    const response = await reportWaking({ outcome: "fine", waitedMs: 10 });

    expect(response.status).toBe(400);
  });

  it("returns 404 for an unknown route", async () => {
    const response = await handler(new Request("http://localhost/api/nope"));

    expect(response.status).toBe(404);
  });
});
