import { useState } from "react";

const THUMBNAIL = { height: 96, width: 96 };
const LARGE = { height: 216, width: 384 };

interface WishPictures {
  readonly imageUrl: string | null;
  readonly pictureUrl: string | null;
}

/**
 * The Wish picture, framed whole, or else the image its link points to,
 * cropped to the thumbnail; nothing when neither loads.
 */
export const WishImage = ({
  large = false,
  wish,
}: {
  readonly large?: boolean;
  readonly wish: WishPictures;
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  const url = wish.pictureUrl ?? wish.imageUrl;

  const thumbnailFit =
    wish.pictureUrl === null ? "object-cover" : "object-contain";

  if (url === null || url === failedUrl) {
    return null;
  }

  return (
    <span
      className={`shrink-0 overflow-hidden ${large ? "bg-background flex w-full justify-center rounded-lg border" : "bg-foreground/5 size-24 rounded-xl"}`}
    >
      <img
        alt=""
        className={`transition duration-250 ease-out motion-reduce:transition-none ${url === loadedUrl ? "opacity-100" : "opacity-0"} ${large ? "h-54 w-auto max-w-full object-contain" : `size-full ${thumbnailFit} group-hover/wish:scale-103`}`}
        height={(large ? LARGE : THUMBNAIL).height}
        loading="lazy"
        onError={() => {
          setFailedUrl(url);
        }}
        onLoad={() => {
          setLoadedUrl(url);
        }}
        ref={(img) => {
          if (img?.complete === true && img.naturalWidth > 0) {
            setLoadedUrl(url);
          }
        }}
        referrerPolicy="no-referrer"
        src={url}
        width={(large ? LARGE : THUMBNAIL).width}
      />
    </span>
  );
};
