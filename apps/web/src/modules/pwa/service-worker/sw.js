// WARNING: never cache a page or an /api response, they hold a User's data.

let worker = ServiceWorkerGlobalScope.prototype;

if (self instanceof ServiceWorkerGlobalScope) {
  worker = self;
} else {
  throw new TypeError("sw.js runs as a service worker only.");
}

const VERSION = "1";
const ASSETS_CACHE = `zenvie-assets-${VERSION}`;
const OFFLINE_CACHE = `wishlist-offline-${VERSION}`;
const OFFLINE_URL = "/offline";
const WAKING_URL = "/waking";

const WAKING_AFTER_MS = 1500;

const WAIT_PAGE_MESSAGE = "wait-page";
const PAGE_READY_MESSAGE = "page-ready";

const WAKING_REPORTS_URL = "/api/waking-reports";

const DETAIL_MAX_LENGTH = 200;

const HELD_FOR_MS = 30_000;

const heldPages = new Map([["", Promise.resolve(Response.error())]]);

heldPages.clear();

const MAX_ASSETS = 200;

worker.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(OFFLINE_CACHE);
      await cache.addAll([
        new Request(OFFLINE_URL, { cache: "reload" }),
        new Request(WAKING_URL, { cache: "reload" }),
      ]);
      await worker.skipWaiting();
    })()
  );
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const kept = new Set([ASSETS_CACHE, OFFLINE_CACHE]);
      const names = await caches.keys();
      const stale = names.filter((name) => !kept.has(name));
      await Promise.all(stale.map(async (name) => await caches.delete(name)));
      await worker.registration.navigationPreload.enable();
      await worker.clients.claim();
    })()
  );
});

const after = async (ms = 0) => {
  const { promise, resolve } = Promise.withResolvers();
  setTimeout(() => {
    resolve(undefined);
  }, ms);

  await promise;
};

const reportFailure = async (error = "") => {
  const detail = error.slice(0, DETAIL_MAX_LENGTH);

  try {
    await fetch(WAKING_REPORTS_URL, {
      body: JSON.stringify({ detail, outcome: "worker-failed", waitedMs: 0 }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    return true;
  } catch {
    return false;
  }
};

worker.addEventListener("message", (event) => {
  const { source } = event;

  if (event.data !== WAIT_PAGE_MESSAGE || !(source instanceof WindowClient)) {
    return;
  }

  event.waitUntil(
    (async () => {
      await heldPages.get(source.url);
      source.postMessage(PAGE_READY_MESSAGE, []);
    })()
  );
});

worker.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== worker.location.origin) {
    return;
  }

  const fromNetwork = async () => {
    try {
      const preloaded = await event.preloadResponse.then((response) =>
        response instanceof Response ? response : undefined
      );

      return preloaded ?? (await fetch(event.request));
    } catch {
      const offline = await caches.match(OFFLINE_URL, {
        cacheName: OFFLINE_CACHE,
      });

      return offline ?? Response.error();
    }
  };

  const refreshWaking = async (page = fromNetwork()) => {
    const response = await page;

    if (!response.ok) {
      return false;
    }

    try {
      const cache = await caches.open(OFFLINE_CACHE);
      await cache.add(new Request(WAKING_URL, { cache: "reload" }));

      return true;
    } catch {
      return false;
    }
  };

  const navigate = async () => {
    const held = heldPages.get(request.url);

    if (held !== undefined) {
      heldPages.delete(request.url);

      return await held;
    }

    const page = fromNetwork();

    if (
      request.destination !== "document" ||
      url.pathname.startsWith("/api/")
    ) {
      return await page;
    }

    event.waitUntil(refreshWaking(page));

    const answered = await Promise.race([page, after(WAKING_AFTER_MS)]);

    const waking =
      answered === undefined
        ? await caches.match(WAKING_URL, { cacheName: OFFLINE_CACHE })
        : undefined;

    if (waking === undefined) {
      return answered ?? (await page);
    }

    heldPages.set(request.url, page);
    event.waitUntil(
      (async () => {
        await page;
        await after(HELD_FOR_MS);

        if (heldPages.get(request.url) === page) {
          heldPages.delete(request.url);
        }
      })()
    );

    return waking;
  };

  const navigateOrPassThrough = async () => {
    try {
      return await navigate();
    } catch (error) {
      event.waitUntil(reportFailure(String(error)));

      return await fetch(request);
    }
  };

  const asset = async () => {
    const cache = await caches.open(ASSETS_CACHE);
    const cached = await cache.match(request);

    if (cached !== undefined) {
      return cached;
    }

    const response = await fetch(request);

    if (response.ok) {
      event.waitUntil(
        (async () => {
          await cache.put(request, response.clone());
          const keys = await cache.keys();
          await Promise.all(
            keys
              .slice(0, -MAX_ASSETS)
              .map(async (key) => await cache.delete(key))
          );
        })()
      );
    }

    return response;
  };

  if (request.mode === "navigate") {
    event.respondWith(navigateOrPassThrough());
  } else if (url.pathname.startsWith("/assets/")) {
    event.respondWith(asset());
  }
});
