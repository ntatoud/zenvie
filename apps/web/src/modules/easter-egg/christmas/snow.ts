/** A snowflake: where it is, in CSS pixels, how big, and how it falls. */
export interface Flake {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly speed: number;
  /** The sway: how far, in px, and where in its swing it starts. */
  readonly sway: number;
  readonly phase: number;
}

const MIN_FLAKES = 60;
const MAX_FLAKES = 160;

const PX_PER_FLAKE = 6;

const MIN_RADIUS_PX = 1.5;
const RADIUS_RANGE_PX = 3;

/** A flake's speed, in px/s: a base, more per px of radius, and some at random. */
const BASE_SPEED_PX_PER_S = 40;
const SPEED_PER_RADIUS_PX = 20;
const SPEED_RANGE_PX_PER_S = 30;

const MIN_SWAY_PX = 8;
const SWAY_RANGE_PX = 16;

/** A steady snow adds at least this many flakes a second, and one more per `PX_PER_STEADY_FLAKE` of width. */
const MIN_STEADY_FLAKES_PER_S = 6;
const PX_PER_STEADY_FLAKE = 60;

const SWAY_PERIOD_PX = 60;

export const flakeCount = (width: number): number =>
  Math.round(Math.min(MAX_FLAKES, Math.max(MIN_FLAKES, width / PX_PER_FLAKE)));

/**
 * A flake above the top of a `width`-wide screen, so it falls in from out of
 * sight: at most `above` pixels above it. A fall spreads its flakes a screen's
 * width above, so they arrive over a few seconds.
 */
export const createFlake = (
  width: number,
  {
    above = width,
    random = Math.random,
  }: { readonly above?: number; readonly random?: () => number } = {}
): Flake => {
  const radius = MIN_RADIUS_PX + random() * RADIUS_RANGE_PX;

  return {
    phase: random() * Math.PI * 2,
    radius,
    // Bigger flakes, nearer, fall faster.
    speed:
      BASE_SPEED_PX_PER_S +
      radius * SPEED_PER_RADIUS_PX +
      random() * SPEED_RANGE_PX_PER_S,
    sway: MIN_SWAY_PX + random() * SWAY_RANGE_PX,
    x: random() * width,
    y: -radius - random() * above,
  };
};

/** How many flakes a second a steady snow adds, for a screen of `width` CSS pixels: a light fall. */
export const steadyRate = (width: number): number =>
  Math.max(MIN_STEADY_FLAKES_PER_S, width / PX_PER_STEADY_FLAKE);

/** Each flake `seconds` later; a flake past the bottom of a `height`-tall screen is gone. */
export const fall = (
  flakes: readonly Flake[],
  seconds: number,
  height: number
): Flake[] =>
  flakes.flatMap((flake) => {
    const y = flake.y + flake.speed * seconds;

    return y - flake.radius < height ? [{ ...flake, y }] : [];
  });

/** Where a flake is drawn across, its sway added: it drifts as it falls. */
export const drawnX = (flake: Flake): number =>
  flake.x + Math.sin(flake.phase + flake.y / SWAY_PERIOD_PX) * flake.sway;
