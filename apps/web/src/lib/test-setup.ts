import { HttpNetworkFrame } from "msw/experimental";
import { afterAll, beforeAll } from "vite-plus/test";

import { worker } from "#/lib/test-worker.ts";

beforeAll(async () => {
  await worker.start({
    onUnhandledFrame: ({ frame, defaults }) => {
      if (
        frame instanceof HttpNetworkFrame &&
        new URL(frame.data.request.url).pathname.startsWith("/api/")
      ) {
        defaults.error();
      }
    },
    quiet: true,
  });
});

afterAll(async () => {
  await worker.stop();
});
