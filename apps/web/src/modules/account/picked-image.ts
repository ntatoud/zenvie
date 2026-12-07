export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Why a picked image is refused before the browser reads it, or `null`. */
export const pickedImageRefusal = (file: File, maxBytes: number) => {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return "unsupported";
  }

  return file.size > maxBytes ? "too-large" : null;
};
