export interface WebHandler {
  readonly handler: (request: Request) => Promise<Response>;
  readonly dispose: () => Promise<void>;
}

/**
 * `toWebHandler` keeps a failed build for good, so one timed-out connection
 * (a Neon compute waking up) would fail every request until the host
 * recycles the process. This builds on first request and retries a failure.
 */
export const lazyWebHandler = (make: () => WebHandler): WebHandler => {
  let built: WebHandler | undefined;

  return {
    dispose: async () => {
      await built?.dispose();
    },
    handler: async (request) => {
      built ??= make();
      const current = built;

      try {
        return await current.handler(request);
      } catch (error) {
        if (built === current) {
          built = undefined;
          await current.dispose();
        }

        throw error;
      }
    },
  };
};
