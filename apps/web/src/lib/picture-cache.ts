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

const markOpened = async () => {
  try {
    const cache = await caches.open(PICTURE_CACHE);
    await cache.put(PICTURE_CACHE_OPENED, new Response(null));
  } catch {
    // WARNING: no Cache Storage (an insecure origin), so no picture is kept either.
  }
};

let marking = Promise.resolve();

/** Marks the picture cache opened, without making the caller wait for it. */
export const openPictureCache = () => {
  marking = markOpened();
};

/** Deletes the picture cache once a mark still on its way has landed. */
export const erasePictureCache = async () => {
  await marking;

  try {
    await caches.delete(PICTURE_CACHE);
  } catch {
    // WARNING: no Cache Storage (an insecure origin), so no picture was kept.
  }
};
