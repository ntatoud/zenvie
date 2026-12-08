// WARNING: never cache an /api or server function response, nor a page the network answered: they hold a User's data.

let worker = ServiceWorkerGlobalScope.prototype;

if (self instanceof ServiceWorkerGlobalScope) {
  worker = self;
} else {
  throw new TypeError("sw.js runs as a service worker only.");
}

const VERSION = "__VERSION__";
const PRECACHE = ["__PRECACHE__"];
const PICTURE_CACHE = "__PICTURE_CACHE__";
const PICTURE_CACHE_OPENED = "__PICTURE_CACHE_OPENED__";

const SHELL_CACHE = `zenvie-shell-${VERSION}`;
const SHELL_URL = "/";
const MAX_PICTURES = 100;

const precached = new Set(PRECACHE);

worker.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(
        [SHELL_URL, ...PRECACHE].map(
          (url) => new Request(url, { cache: "reload" })
        )
      );
    })()
  );
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const kept = new Set([SHELL_CACHE, PICTURE_CACHE]);
      const names = await caches.keys();

      const stale = names.flatMap((name) =>
        kept.has(name) ? [] : [caches.delete(name)]
      );

      await Promise.all(stale);
      await worker.clients.claim();
    })()
  );
});

const openedMark = new URL(PICTURE_CACHE_OPENED, worker.location.origin).href;

const pictureCacheOpenedByPage = async () => {
  const cache = await caches.open(PICTURE_CACHE);

  if ((await cache.match(openedMark)) !== undefined) {
    return cache;
  }

  await caches.delete(PICTURE_CACHE);

  return null;
};

const trimPictures = async () => {
  const cache = await pictureCacheOpenedByPage();

  if (cache === null) {
    return;
  }

  const pictures = await cache.keys();

  const oldest = pictures
    .slice(0, -MAX_PICTURES)
    .flatMap((key) => (key.url === openedMark ? [] : [cache.delete(key)]));

  await Promise.all(oldest);
};

worker.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const own = url.origin === worker.location.origin;

  const shellOrNetwork = async () => {
    try {
      return await fetch(request);
    } catch {
      const shell = await caches.match(SHELL_URL, { cacheName: SHELL_CACHE });

      return shell ?? Response.error();
    }
  };

  const precachedOrNetwork = async () => {
    const cached = await caches.match(request, {
      cacheName: SHELL_CACHE,
      ignoreVary: true,
    });

    return cached ?? (await fetch(request));
  };

  const pictureOrKept = async () => {
    try {
      const response = await fetch(request);
      const copy = response.clone();

      const save = async () => {
        const usable = copy.ok || copy.type === "opaque";

        if (!usable || !(await caches.has(PICTURE_CACHE))) {
          return;
        }

        const cache = await pictureCacheOpenedByPage();

        await cache?.put(request, copy);
        await trimPictures();
      };

      event.waitUntil(save().catch(() => null));

      return response;
    } catch {
      const kept = await caches.match(request, { cacheName: PICTURE_CACHE });

      return kept ?? Response.error();
    }
  };

  const isPicture = () =>
    request.destination === "image" &&
    (!own || url.pathname.startsWith("/pictures/"));

  const navigationStrategy = () =>
    own && !url.pathname.startsWith("/api/") ? "shell" : "network";

  const resourceStrategy = () => {
    if (own && precached.has(url.pathname)) {
      return "precached";
    }

    return isPicture() ? "picture" : "network";
  };

  const strategy = () => {
    if (request.method !== "GET") {
      return "network";
    }

    return request.mode === "navigate"
      ? navigationStrategy()
      : resourceStrategy();
  };

  const answers = {
    network: undefined,
    picture: pictureOrKept,
    precached: precachedOrNetwork,
    shell: shellOrNetwork,
  };

  const answer = answers[strategy()];

  if (answer !== undefined) {
    event.respondWith(answer());
  }
});
