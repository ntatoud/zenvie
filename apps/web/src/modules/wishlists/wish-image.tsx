import { RiGiftLine } from "@remixicon/react";
import { useState } from "react";

export const WishImage = ({ url }: { readonly url: string | null }) => {
  // A link to an image that no longer loads shows no image, not a broken one.
  // Kept by link, so a new link is tried again.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = url !== null && url !== failedUrl;

  return (
    <span className="bg-muted text-muted-foreground flex aspect-4/3 w-full items-center justify-center overflow-hidden">
      {showImage ? (
        // Decorative: the title names the Wish. No referrer, so a site
        // that refuses images linked from elsewhere still serves it.
        <img
          alt=""
          className="size-full object-cover"
          loading="lazy"
          onError={() => {
            setFailedUrl(url);
          }}
          referrerPolicy="no-referrer"
          src={url}
        />
      ) : (
        <RiGiftLine aria-hidden className="size-8 opacity-40" />
      )}
    </span>
  );
};
