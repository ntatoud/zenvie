/**
 * The Cache Storage the service worker keeps seen pictures in. It keeps them
 * only while this cache exists: it opens with a User's copy on the device and
 * goes with it, so a visitor keeps none.
 */
export const PICTURE_CACHE = "zenvie-pictures";

export const openPictureCache = async () => {
  try {
    await caches.open(PICTURE_CACHE);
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
