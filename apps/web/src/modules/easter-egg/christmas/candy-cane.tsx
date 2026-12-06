import { cn } from "cn";
import { useId } from "react";

const CANE = "M10 49V16a6.5 6.5 0 0 1 13 0v4";

const SHINE = "M8.6 46.5V16.5a8 8 0 0 1 2.9-6.2";

interface CandyCaneColors {
  readonly candy: string;
  readonly stripe: string;
}

// Literal: the Open Graph renderer draws an SVG without the page's CSS.
// oxlint-disable-next-line shadcn/no-raw-colors
export const LIGHT_CANDY_CANE_COLORS: CandyCaneColors = {
  candy: "#fffdf8",
  stripe: "#c2152f",
};

/** A decorative candy cane for the Christmas Open Graph image, in literal `colors`. */
export const CandyCane = ({
  className,
  colors,
}: {
  readonly className?: string;
  readonly colors: CandyCaneColors;
}) => {
  const id = useId();
  const stripes = `${id}-stripes`;
  const shadow = `${id}-shadow`;

  return (
    <svg
      aria-hidden
      className={cn("pointer-events-none h-14 w-8", className)}
      fill="none"
      strokeLinecap="round"
      viewBox="0 0 30 54"
    >
      <defs>
        <pattern
          height="6"
          id={stripes}
          patternTransform="rotate(35)"
          patternUnits="userSpaceOnUse"
          width="6"
        >
          <rect fill={colors.candy} height="6" width="6" />
          <rect fill={colors.stripe} height="6" width="2.6" />
        </pattern>
        <filter height="140%" id={shadow} width="200%" x="-50%" y="-20%">
          {/* A shadow reads as darkness on any background: not a color of the theme. */}
          <feDropShadow
            dx="0.8"
            dy="1.4"
            // oxlint-disable-next-line shadcn/no-raw-colors
            floodColor="#000"
            floodOpacity="0.28"
            stdDeviation="1"
          />
        </filter>
      </defs>
      <g filter={`url(#${shadow})`}>
        <path d={CANE} stroke={`url(#${stripes})`} strokeWidth="6.5" />
        {/* oxlint-disable-next-line shadcn/no-raw-colors */}
        <path d={SHINE} stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2" />
      </g>
    </svg>
  );
};
