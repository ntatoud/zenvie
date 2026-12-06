// Served as written at /sw.js (`src/routes/sw[.]js.ts`). It never caches a page
// or an /api response, which hold a User's data: a slow page is held in memory
// only, for the reload of the waking page that stands in for it.

if (!(self instanceof ServiceWorkerGlobalScope)) {
  throw new TypeError("sw.js runs as a service worker only.");
}

/** @type {ServiceWorkerGlobalScope} */
const worker = self;

const VERSION = "1";
const ASSETS_CACHE = `zenvie-assets-${VERSION}`;
const OFFLINE_CACHE = `wishlist-offline-${VERSION}`;
const OFFLINE_URL = "/offline";
const WAKING_URL = "/waking";

// A navigation slower than this shows the waking page (a cold start).
const WAKING_AFTER_MS = 1500;

// The waking page's messages (`waking-document.ts`).
const WAIT_PAGE_MESSAGE = "wait-page";
const PAGE_READY_MESSAGE = "page-ready";

const WAKING_REPORTS_URL = "/api/waking-reports";

const DETAIL_MAX_LENGTH = 200;

// A held page is dropped once served, or after this long.
const HELD_FOR_MS = 30_000;

/** @type {Map<string, Promise<Response>>} The slow pages, by URL. */
const heldPages = new Map();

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

/** @param {Promise<unknown>} preload The lib types `preloadResponse` as `Promise<any>`. */
const preloadedPage = async (preload) => {
  const response = await preload;

  return response instanceof Response ? response : undefined;
};

/** @param {FetchEvent} event The navigation. */
const fromNetwork = async (event) => {
  try {
    const preloaded = await preloadedPage(event.preloadResponse);

    return preloaded ?? (await fetch(event.request));
  } catch {
    const offline = await caches.match(OFFLINE_URL, {
      cacheName: OFFLINE_CACHE,
    });

    return offline ?? Response.error();
  }
};

/** @param {number} ms How long to wait. */
const after = async (ms) => {
  /** @type {PromiseWithResolvers<undefined>} */
  const { promise, resolve } = Promise.withResolvers();
  setTimeout(() => {
    resolve(undefined);
  }, ms);

  await promise;
};

/**
 * Refetches the waking page once a page has answered, so it follows the
 * Feature flags and the Language.
 *
 * @param {Promise<Response>} page The page that answers first.
 */
const refreshWaking = async (page) => {
  const response = await page;

  if (!response.ok) {
    return;
  }

  try {
    const cache = await caches.open(OFFLINE_CACHE);
    await cache.add(new Request(WAKING_URL, { cache: "reload" }));
  } catch {
    // Offline or failing: the cached waking page stays.
  }
};

/**
 * The page, or the waking page when it is slow. Not for a frame, nor for
 * `/api`, whose navigations download a file.
 *
 * @param {FetchEvent} event The navigation.
 */
const navigate = async (event) => {
  const { url } = event.request;
  const held = heldPages.get(url);

  if (held !== undefined) {
    heldPages.delete(url);

    return await held;
  }

  const page = fromNetwork(event);

  if (
    event.request.destination !== "document" ||
    new URL(url).pathname.startsWith("/api/")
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

  heldPages.set(url, page);
  event.waitUntil(
    (async () => {
      await page;
      await after(HELD_FOR_MS);

      if (heldPages.get(url) === page) {
        heldPages.delete(url);
      }
    })()
  );

  return waking;
};

/**
 * Reports a throw to the server, whose logs are the only place it shows.
 *
 * @param {unknown} error What was thrown.
 */
const reportFailure = async (error) => {
  const detail = String(error).slice(0, DETAIL_MAX_LENGTH);

  try {
    await fetch(WAKING_REPORTS_URL, {
      body: JSON.stringify({ detail, outcome: "worker-failed", waitedMs: 0 }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
  } catch {
    // Offline: nothing reaches the server.
  }
};

/**
 * `navigate`, or the page as is when it throws: a bug here never stands
 * between a User and the page.
 *
 * @param {FetchEvent} event The navigation.
 */
const navigateOrPassThrough = async (event) => {
  try {
    return await navigate(event);
  } catch (error) {
    event.waitUntil(reportFailure(error));

    return await fetch(event.request);
  }
};

/** @param {Cache} cache Keys keep insertion order: the oldest go first. */
const trimAssets = async (cache) => {
  const keys = await cache.keys();
  await Promise.all(
    keys.slice(0, -MAX_ASSETS).map(async (key) => await cache.delete(key))
  );
};

/** @param {FetchEvent} event A file's name holds its hash: the cache comes first. */
const asset = async (event) => {
  const cache = await caches.open(ASSETS_CACHE);
  const cached = await cache.match(event.request);

  if (cached !== undefined) {
    return cached;
  }

  const response = await fetch(event.request);

  if (response.ok) {
    event.waitUntil(
      (async () => {
        await cache.put(event.request, response.clone());
        await trimAssets(cache);
      })()
    );
  }

  return response;
};

// The waking page hears when the page it stands in for has answered.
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

  if (request.mode === "navigate") {
    event.respondWith(navigateOrPassThrough(event));
  } else if (url.pathname.startsWith("/assets/")) {
    event.respondWith(asset(event));
  }
});
