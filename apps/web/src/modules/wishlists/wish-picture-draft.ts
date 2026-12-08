/**
 * What the Wish form will do to the Wish picture on submit: keep it, remove
 * it, or set the image picked at `src`, not yet fitted or encoded.
 */
export type WishPictureDraft =
  | { readonly kind: "keep" }
  | { readonly kind: "remove" }
  | { readonly kind: "set"; readonly src: string };

export type WishPictureChange =
  | { readonly kind: "keep" }
  | { readonly kind: "remove" }
  | { readonly bytes: Uint8Array<ArrayBuffer>; readonly kind: "set" }
  | { readonly address: string; readonly kind: "copy" };

export const KEEP_PICTURE = { kind: "keep" } as const;

export const REMOVE_PICTURE = { kind: "remove" } as const;

/** The picture the form shows: the one picked, none once removed, or the Wish's own. */
export const shownPicture = (
  draft: WishPictureDraft,
  pictureUrl: string | null
) => {
  if (draft.kind === "set") {
    return draft.src;
  }

  return draft.kind === "remove" ? null : pictureUrl;
};
