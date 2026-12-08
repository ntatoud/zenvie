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

const SHELL_CACHE = `zenvie-shell-${VERSION}`;
const SHELL_URL = "/";
const MAX_PICTURES = 300;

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

const shellOrNetwork = async (request = new Request(SHELL_URL)) => {
  try {
    return await fetch(request);
  } catch {
    const shell = await caches.match(SHELL_URL, { cacheName: SHELL_CACHE });

    return shell ?? Response.error();
  }
};

const precachedOrNetwork = async (request = new Request(SHELL_URL)) => {
  const cached = await caches.match(request, {
    cacheName: SHELL_CACHE,
    ignoreVary: true,
  });

  return cached ?? (await fetch(request));
};

const keepPicture = async (request = new Request(SHELL_URL)) => {
  const cached = await caches.match(request, { cacheName: PICTURE_CACHE });

  if (cached !== undefined) {
    return { response: cached, saved: Promise.resolve() };
  }

  const response = await fetch(request);
  const keeps = response.ok || response.type === "opaque";
  const kept = response.clone();

  const save = async () => {
    if (!keeps || !(await caches.has(PICTURE_CACHE))) {
      return;
    }

    const cache = await caches.open(PICTURE_CACHE);
    await cache.put(request, kept);
    const keys = await cache.keys();
    await Promise.all(
      keys.slice(0, -MAX_PICTURES).map(async (key) => await cache.delete(key))
    );
  };

  return { response, saved: save() };
};

const isOwn = (url = new URL(SHELL_URL, worker.location.origin)) =>
  url.origin === worker.location.origin;

const navigationStrategy = (url = new URL(SHELL_URL, worker.location.origin)) =>
  isOwn(url) && !url.pathname.startsWith("/api/") ? "shell" : "network";

const resourceStrategy = (
  request = new Request(SHELL_URL),
  url = new URL(SHELL_URL, worker.location.origin)
) => {
  if (isOwn(url) && precached.has(url.pathname)) {
    return "precached";
  }

  return request.destination === "image" ? "picture" : "network";
};

const strategyOf = (request = new Request(SHELL_URL)) => {
  const url = new URL(request.url);

  if (request.method !== "GET") {
    return "network";
  }

  return request.mode === "navigate"
    ? navigationStrategy(url)
    : resourceStrategy(request, url);
};

worker.addEventListener("fetch", (event) => {
  const { request } = event;

  const picture = async () => {
    const { response, saved } = await keepPicture(request);
    event.waitUntil(saved.catch(() => null));

    return response;
  };

  const answers = {
    network: undefined,
    picture,
    precached: async () => await precachedOrNetwork(request),
    shell: async () => await shellOrNetwork(request),
  };

  const answer = answers[strategyOf(request)];

  if (answer !== undefined) {
    event.respondWith(answer());
  }
});
