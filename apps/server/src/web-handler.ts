interface WebHandler {
  readonly handler: (request: Request) => Promise<Response>;
  readonly dispose: () => Promise<void>;
}

export const lazyWebHandler = (make: () => WebHandler) => {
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
  } satisfies WebHandler;
};
