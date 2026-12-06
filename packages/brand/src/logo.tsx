import { useId } from "react";
import type { ReactElement } from "react";

interface GiftColors {
  readonly box: string;
  readonly bow: string;
}

/**
 * The gift in the light theme's colors (`theme.css`): an ultramarine box and a
 * butter bow. Literal colors, for a renderer that draws an SVG apart from the
 * page's CSS (the Open Graph image's), where the theme cannot reach its parts.
 */
// oxlint-disable-next-line shadcn/no-raw-colors
export const LIGHT_GIFT_COLORS: GiftColors = { bow: "#f3ba25", box: "#213bdb" };

/** The gift of the Christmas theme in light, as `LIGHT_GIFT_COLORS`: a red box and a green bow. */
// oxlint-disable-next-line shadcn/no-raw-colors
export const CHRISTMAS_LIGHT_GIFT_COLORS: GiftColors = {
  bow: "#0a7e3a",
  box: "#c2152f",
};

/**
 * The gift alone, 1em tall, as the logo draws it in place of the Z: the box
 * takes `--logo-box`, the bow `--logo-bow`, and the Z is cut out of the box.
 * Decorative: it hides from screen readers.
 */
export const GiftMark = ({
  className,
  colors,
}: {
  readonly className?: string | undefined;
  /** Fills that replace the theme's: see `LIGHT_GIFT_COLORS`. */
  readonly colors?: GiftColors | undefined;
}): ReactElement => {
  const zId = useId();

  // The viewBox starts 3.6 units higher than the drawing and holds all of it,
  // so a renderer that clips an SVG to its box (the Open Graph image's) keeps
  // it whole. Moved 0.1em down, the box sits below the baseline and the
  // letters stand a little higher.
  return (
    <svg
      className={`relative top-[0.1em] ${className ?? ""}`}
      aria-hidden
      height="1.1em"
      viewBox="16 10.4 32 39.6"
      width="0.89em"
    >
      <defs>
        <mask height="64" id={zId} maskUnits="userSpaceOnUse" width="64">
          {/* A mask reads luminance, not a color of the theme: white keeps the box, black cuts the Z. */}
          {/* oxlint-disable-next-line shadcn/no-raw-colors */}
          <rect fill="white" height="26" rx="4" width="32" x="16" y="24" />
          <path
            d="M10 30.5H42L22 43.5H54"
            fill="none"
            // oxlint-disable-next-line shadcn/no-raw-colors
            stroke="black"
            strokeLinejoin="round"
            strokeWidth="5"
          />
        </mask>
      </defs>
      {/* `currentColor` for a renderer that draws the SVG without the page's CSS; the class wins in a browser. */}
      <rect
        className={colors ? undefined : "fill-logo-box"}
        fill={colors?.box ?? "currentColor"}
        height="26"
        mask={`url(#${zId})`}
        rx="4"
        width="32"
        x="16"
        y="24"
      />
      <g
        className={colors ? undefined : "fill-logo-bow"}
        fill={colors?.bow ?? "currentColor"}
        transform="translate(32 24)"
      >
        <path d="M0 0C-5.5 0-11-3-9.8-7.2C-8.6-11.2-2.5-9.5 0 0Z" />
        <path d="M0 0C5.5 0 11-3 9.8-7.2C8.6-11.2 2.5-9.5 0 0Z" />
        <circle r="3.2" />
      </g>
    </svg>
  );
};

/**
 * The name, with the gift as its Z, cut out of the box so the page shows
 * through. Colors come from `--logo-box` and `--logo-bow` in `theme.css`.
 * `src/wordmark.svg` is the same drawing.
 */
export const Logo = ({
  label,
  className,
  giftColors,
}: {
  /** The app's name, from the message catalog, which screen readers say. */
  readonly label: string;
  readonly className?: string | undefined;
  /** Fills for the gift that replace the theme's: see `LIGHT_GIFT_COLORS`. */
  readonly giftColors?: GiftColors | undefined;
}): ReactElement => (
  <span
    aria-label={label}
    className={`font-logo inline-flex items-baseline gap-px font-extrabold tracking-tight ${className ?? ""}`}
    role="img"
  >
    <GiftMark colors={giftColors} />
    {/* The rest of the brand's name, drawn as letters: not a message. */}
    <span aria-hidden>envie</span>
  </span>
);
