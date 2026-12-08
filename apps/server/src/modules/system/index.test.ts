import { describe, expect, it } from "vite-plus/test";

import { testApp } from "#/test/harness.ts";

describe("/api", () => {
  const handler = testApp();

  it("GET /api/health returns ok", async () => {
    const response = await handler(new Request("http://localhost/api/health"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "ok" });
  });

  it("returns 404 for an unknown route", async () => {
    const response = await handler(new Request("http://localhost/api/nope"));

    expect(response.status).toBe(404);
  });
});
