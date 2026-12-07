import { describe, expect, it } from "vite-plus/test";

import { lazyWebHandler } from "#/web-handler.ts";

const request = () => new Request("http://localhost/api/health");

const builds = (failures: number) => {
  const made: { disposed: boolean }[] = [];

  const make = () => {
    const build = { disposed: false };
    const fails = made.length < failures;
    made.push(build);

    return {
      dispose: async () => {
        build.disposed = true;
        await Promise.resolve();
      },
      handler: async () => {
        await Promise.resolve();

        if (fails) {
          throw new Error("Cannot connect to Postgres");
        }

        return new Response(null, { status: 200 });
      },
    };
  };

  return { made, make };
};

describe(lazyWebHandler, () => {
  it("builds nothing before the first request", () => {
    const { made, make } = builds(0);

    lazyWebHandler(make);

    expect(made).toHaveLength(0);
  });

  it("keeps a build that served", async () => {
    const { made, make } = builds(0);
    const { handler } = lazyWebHandler(make);

    await handler(request());
    await handler(request());

    expect(made).toHaveLength(1);
  });

  it("builds again on the request after a failed build, and disposes of it", async () => {
    const { made, make } = builds(1);
    const { handler } = lazyWebHandler(make);

    await expect(handler(request())).rejects.toThrow(
      "Cannot connect to Postgres"
    );
    const response = await handler(request());

    expect(response.status).toBe(200);
    expect(made).toHaveLength(2);
    expect(made[0]?.disposed).toBeTruthy();
  });

  it("builds once for requests that wait on the same failed build", async () => {
    const { made, make } = builds(1);
    const { handler } = lazyWebHandler(make);

    await Promise.allSettled([handler(request()), handler(request())]);

    expect(made).toHaveLength(1);
  });
});
