import { cn } from "cn";

import {
  CHRISTMAS_LIGHT_GIFT_COLORS,
  GiftMark,
  LIGHT_GIFT_COLORS,
  Logo,
} from "@zenvie/brand/logo";
import { m } from "@zenvie/i18n/messages";

import {
  CandyCane,
  LIGHT_CANDY_CANE_COLORS,
} from "#/modules/easter-egg/christmas/candy-cane.tsx";
import { StillSnow } from "#/modules/easter-egg/christmas/still-snow.tsx";

/**
 * Where each gift floats, how big and how it leans: the recipe of `Backdrop`
 * (`src/modules/app/backdrop.tsx`), sized for 1200×630 and kept clear of the
 * logo and the tagline.
 */
const GIFTS = [
  "top-1/10 left-1/12 text-8xl -rotate-12",
  "top-1/12 left-1/3 text-5xl rotate-6",
  "top-1/8 right-1/4 text-6xl -rotate-6",
  "top-1/6 right-1/12 text-9xl rotate-12",
  "bottom-1/6 left-1/20 text-7xl rotate-6",
  "bottom-1/12 left-1/4 text-6xl -rotate-12",
  "bottom-1/10 right-1/4 text-5xl rotate-12",
  "bottom-1/8 right-1/20 text-8xl -rotate-6",
] as const;

/** The gifts where the candy canes of the Christmas image stand: it leaves them out. */
const UNDER_CANES = new Set<string>([GIFTS[3], GIFTS[4]]);

/**
 * Rendered by Takumi with the app's stylesheet: flexbox only, and no
 * `color-mix()`, so fade a color with `opacity-*` on its own layer, not
 * `bg-x/10`. The gift takes literal colors: Takumi draws SVG without the theme.
 */
export const OpenGraphImage = ({
  christmas,
}: {
  /** In the Christmas theme's colors, which `[data-christmas-theme]` gives. */
  readonly christmas: boolean;
}) => {
  const gifts = christmas
    ? GIFTS.filter((gift) => !UNDER_CANES.has(gift))
    : GIFTS;

  return (
    <div
      data-christmas-theme={christmas ? "" : undefined}
      className="bg-background text-foreground relative isolate flex size-full flex-col items-center justify-center gap-10 overflow-hidden text-center font-sans"
    >
      {gifts.map((gift) => (
        <div
          className={cn("text-primary absolute flex opacity-10", gift)}
          key={gift}
        >
          <GiftMark />
        </div>
      ))}
      {christmas ? (
        <>
          <CandyCane
            className="absolute top-12 right-40 h-64 w-36 rotate-12"
            colors={LIGHT_CANDY_CANE_COLORS}
          />
          <CandyCane
            className="absolute bottom-10 left-36 h-48 w-28 -scale-x-100 -rotate-12"
            colors={LIGHT_CANDY_CANE_COLORS}
          />
          {/* After the canes: the one at the bottom stands in the snow. */}
          <StillSnow className="absolute inset-0" />
        </>
      ) : null}
      <Logo
        className="text-9xl"
        giftColors={christmas ? CHRISTMAS_LIGHT_GIFT_COLORS : LIGHT_GIFT_COLORS}
        label={m.common_app_name()}
      />
      <span className="max-w-3xl text-4xl leading-snug font-medium tracking-tight text-balance opacity-60">
        {m.app_description()}
      </span>
    </div>
  );
};
