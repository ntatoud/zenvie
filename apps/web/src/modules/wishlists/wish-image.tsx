import { RiGiftLine } from "@remixicon/react";
import { useState } from "react";

export const WishImage = ({ url }: { readonly url: string | null }) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = url !== null && url !== failedUrl;

  return (
    <span className="bg-muted text-muted-foreground flex aspect-4/3 w-full items-center justify-center overflow-hidden">
      {showImage ? (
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
