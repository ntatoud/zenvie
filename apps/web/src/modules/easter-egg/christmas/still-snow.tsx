/** `--snow` and `--candy` of the Christmas theme in light, literal for the image's renderer. */
// oxlint-disable-next-line shadcn/no-raw-colors
const SNOW = "#bfd9e8";

// oxlint-disable-next-line shadcn/no-raw-colors
const CANDY = "#fffdf8";

const WIDTH = 1200;
const HEIGHT = 630;

// oxlint-disable no-magic-numbers -- coordinates drawn at random: a name per flake would say nothing
/**
 * Flakes scattered unevenly, a few big and many small, clear of the logo and
 * the tagline (x 300 to 900, y 160 to 480): `[x, y, radius, opacity]`, drawn
 * at random once, then written down so every render shows the same snow.
 */
const FLAKES = [
  [865, 68, 3.6, 0.84],
  [41, 369, 3.4, 0.81],
  [1138, 174, 8.2, 0.9],
  [140, 113, 6.8, 0.62],
  [77, 127, 2.9, 0.85],
  [187, 75, 8.2, 0.87],
  [1106, 368, 7.1, 0.98],
  [550, 151, 2.3, 0.8],
  [962, 464, 6.4, 0.78],
  [231, 563, 3.3, 0.85],
  [185, 143, 2.6, 0.76],
  [99, 348, 3.2, 0.9],
  [889, 143, 3.7, 0.82],
  [365, 545, 4.3, 0.94],
  [244, 88, 6.6, 0.77],
  [140, 288, 4.8, 0.7],
  [103, 249, 2.9, 0.64],
  [637, 115, 4.2, 0.91],
  [601, 491, 2.2, 0.85],
  [1135, 320, 2, 0.63],
  [1111, 535, 6.5, 0.9],
  [1031, 4, 7.1, 0.88],
  [650, 143, 5.8, 0.56],
  [48, 296, 8.1, 0.79],
  [1174, 167, 8.8, 0.93],
  [162, 301, 2.1, 0.76],
  [762, 123, 4.9, 0.62],
  [11, 165, 2.1, 0.62],
  [35, 273, 6.9, 0.73],
  [467, 7, 4.6, 0.66],
  [222, 393, 7.4, 0.8],
  [1088, 82, 6.4, 0.8],
  [1062, 402, 6, 0.98],
  [771, 495, 7, 0.9],
  [941, 398, 5.2, 0.96],
  [344, 130, 6.1, 0.81],
  [339, 158, 2.2, 0.88],
  [991, 92, 6.3, 0.85],
  [1163, 476, 2.6, 0.81],
  [234, 394, 8.3, 0.75],
  [274, 500, 7.1, 0.8],
  [228, 183, 5.5, 0.75],
  [639, 540, 3.7, 0.56],
  [287, 294, 4.7, 0.88],
  [43, 139, 2.3, 0.84],
  [555, 530, 5.3, 0.98],
  [1089, 457, 5.5, 0.91],
  [914, 480, 6.5, 0.58],
  [530, 543, 4.3, 0.88],
  [647, 111, 7.5, 0.95],
  [922, 564, 2.3, 0.81],
  [1185, 521, 3.4, 0.72],
  [198, 408, 2.6, 0.96],
  [325, 495, 8.7, 0.71],
  [816, 22, 7.2, 0.89],
  [29, 301, 7.5, 0.65],
  [262, 135, 2, 0.71],
  [428, 551, 3.4, 0.56],
  [230, 154, 2.5, 0.62],
  [559, 152, 5.9, 0.9],
  [258, 357, 3.8, 0.76],
  [1178, 548, 8.5, 0.9],
  [1137, 10, 7, 0.7],
  [438, 86, 5.7, 0.8],
] as const;
// oxlint-enable no-magic-numbers

const BANK =
  "M0 588C120 566 230 582 360 576S610 560 760 572 1010 584 1110 570 1180 566 1200 572V630H0Z";

const BANK_SHADE =
  "M0 580C120 558 230 574 360 568S610 552 760 564 1010 576 1110 562 1180 558 1200 564V630H0Z";

/**
 * Snow that stands still over the Christmas Open Graph image: flakes, and a
 * bank along the bottom. Literal colors, those of `--snow` and `--candy` in
 * light, as its renderer draws an SVG without the page's CSS. Decorative.
 */
export const StillSnow = ({ className }: { readonly className?: string }) => (
  <svg
    aria-hidden
    className={className}
    height={HEIGHT}
    viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    width={WIDTH}
  >
    {FLAKES.map(([x, y, r, opacity]) => (
      <circle
        cx={x}
        cy={y}
        fill={SNOW}
        key={`${x}-${y}`}
        opacity={opacity}
        r={r}
      />
    ))}
    <path d={BANK_SHADE} fill={SNOW} />
    <path d={BANK} fill={CANDY} />
  </svg>
);
