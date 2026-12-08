export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Why a picked image is refused before the browser reads it, as the message
 * to show, or `null`.
 */
export const pickedImageRefusal = (
  file: File,
  {
    maxBytes,
    tooLarge,
    unsupported,
  }: {
    readonly maxBytes: number;
    readonly tooLarge: () => string;
    readonly unsupported: () => string;
  }
) => {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return unsupported();
  }

  return file.size > maxBytes ? tooLarge() : null;
};
