import { useState } from "react";

const THUMBNAIL = { height: 96, width: 96 };
const LARGE = { height: 216, width: 384 };

export const WishImage = ({
  large = false,
  url,
}: {
  readonly large?: boolean;
  readonly url: string | null;
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (url === null || url === failedUrl) {
    return null;
  }

  return (
    <span
      className={`bg-background shrink-0 overflow-hidden ${large ? "flex w-full justify-center rounded-lg border" : "size-24 rounded-xl"}`}
    >
      <img
        alt=""
        className={
          large
            ? "h-54 w-auto max-w-full object-contain"
            : "size-full object-cover transition-transform duration-250 ease-out group-hover/wish:scale-103 motion-reduce:transition-none"
        }
        height={(large ? LARGE : THUMBNAIL).height}
        loading="lazy"
        onError={() => {
          setFailedUrl(url);
        }}
        referrerPolicy="no-referrer"
        src={url}
        width={(large ? LARGE : THUMBNAIL).width}
      />
    </span>
  );
};
