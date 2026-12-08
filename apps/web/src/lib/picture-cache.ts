/**
 * The Cache Storage the service worker keeps seen pictures in. It keeps them
 * only while this cache holds `PICTURE_CACHE_OPENED`: the page puts it there
 * with a User's copy and deletes the cache with it, so a visitor keeps none.
 */
export const PICTURE_CACHE = "zenvie-pictures";

/**
 * The entry that says the page opened the picture cache. The worker saves no
 * picture in a cache without it, as its own `caches.open` would create one.
 */
export const PICTURE_CACHE_OPENED = "/zenvie-pictures-opened";

export const openPictureCache = async () => {
  try {
    const cache = await caches.open(PICTURE_CACHE);
    await cache.put(PICTURE_CACHE_OPENED, new Response(null));
  } catch {
    // WARNING: no Cache Storage (an insecure origin), so no picture is kept either.
  }
};

export const erasePictureCache = async () => {
  try {
    await caches.delete(PICTURE_CACHE);
  } catch {
    // WARNING: no Cache Storage (an insecure origin), so no picture was kept.
  }
};
