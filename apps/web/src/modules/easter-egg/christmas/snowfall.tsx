import { useEffect } from "react";

import { answerLetItSnow } from "#/modules/easter-egg/christmas/let-it-snow.ts";
import {
  createFlake,
  drawnX,
  fall,
  flakeCount,
  steadyRate,
} from "#/modules/easter-egg/christmas/snow.ts";
import type { Flake } from "#/modules/easter-egg/christmas/snow.ts";

const MS_PER_S = 1000;

const MAX_FRAME_S = 0.1;

/** A flake's opacity: this much, and more by its radius, a full 1 more per `RADIUS_PER_OPACITY_PX`. */
const MIN_FLAKE_OPACITY = 0.5;
const RADIUS_PER_OPACITY_PX = 9;

const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

const fit = (element: HTMLCanvasElement) => {
  const { devicePixelRatio: ratio, innerHeight, innerWidth } = window;

  if (
    element.width === innerWidth * ratio &&
    element.height === innerHeight * ratio
  ) {
    return;
  }

  element.width = innerWidth * ratio;
  element.height = innerHeight * ratio;
  element.getContext("2d")?.setTransform(ratio, 0, 0, ratio, 0, 0);
};

/**
 * Snow drawn on a canvas, outside React. A fall adds flakes at once; a steady
 * snow adds a few each second while a page asks for it. Frames are drawn only
 * while a flake falls or a steady snow goes on.
 */
const createSnowfall = () => {
  /** The canvases on the page, the last one drawn on: two pages may each bring one. */
  let canvases: HTMLCanvasElement[] = [];
  const current = () => canvases.at(-1) ?? null;
  let flakes: Flake[] = [];
  let frame: number | null = null;
  /** The pages asking for a steady snow: two at once snow no harder. */
  let steady = 0;
  let owed = 0;

  const draw = (previous: number) => (now: number) => {
    const canvas = current();
    const context = canvas?.getContext("2d");

    if (canvas === null || context === undefined || context === null) {
      frame = null;

      return;
    }

    fit(canvas);
    const { innerHeight: height, innerWidth: width } = window;
    // A tab in the background stops the frames, so a frame never covers more.
    const seconds = Math.min(MAX_FRAME_S, (now - previous) / MS_PER_S);
    flakes = fall(flakes, seconds, height);

    if (steady > 0) {
      owed += steadyRate(width) * seconds;
      const added = Math.floor(owed);
      owed -= added;
      flakes = [
        ...flakes,
        ...Array.from({ length: added }, () =>
          createFlake(width, { above: 20 })
        ),
      ];
    }

    context.clearRect(0, 0, width, height);
    // `text-snow` gives the canvas the theme's snow, resolved for its scheme.
    context.fillStyle = getComputedStyle(canvas).color;

    for (const flake of flakes) {
      context.globalAlpha =
        MIN_FLAKE_OPACITY + flake.radius / RADIUS_PER_OPACITY_PX;
      context.beginPath();
      context.arc(drawnX(flake), flake.y, flake.radius, 0, Math.PI * 2);
      context.fill();
    }

    frame =
      flakes.length > 0 || steady > 0 ? requestAnimationFrame(draw(now)) : null;
  };

  const start = () => {
    if (current() !== null && !reducedMotion()) {
      frame ??= requestAnimationFrame(draw(performance.now()));
    }
  };

  return {
    /** A canvas's ref: draws on it until React removes it. */
    attach: (element: HTMLCanvasElement) => {
      canvases = [...canvases, element];

      // A page that asked for a steady snow before the canvas was there.
      if (steady > 0) {
        start();
      }

      return () => {
        canvases = canvases.filter((each) => each !== element);

        if (canvases.length === 0 && frame !== null) {
          cancelAnimationFrame(frame);
          frame = null;
        }
      };
    },
    letItSnow: () => {
      const canvas = current();

      if (canvas === null || reducedMotion()) {
        return;
      }

      fit(canvas);
      flakes = [
        ...flakes,
        ...Array.from({ length: flakeCount(window.innerWidth) }, () =>
          createFlake(window.innerWidth)
        ),
      ];
      start();
    },
    /** Snows lightly until the returned function is called: the flakes already falling land. */
    snowSteadily: () => {
      steady += 1;
      start();

      return () => {
        steady -= 1;
      };
    },
  };
};

/** The snow that falls in front of the page, at a celebration: `SnowfallCanvas` gives it its canvas. */
const burst = createSnowfall();

/** The light snow behind a page a visitor stops on: `SteadySnow` gives it its canvas. */
const background = createSnowfall();

/**
 * Snow over the page, from `letItSnow`: a canvas above everything that lets
 * every tap through, and draws only while snow falls. Not under a reduced
 * motion. Loaded only with the Christmas theme (`SnowfallLayer`).
 */
export const SnowfallCanvas = () => {
  useEffect(() => answerLetItSnow(burst.letItSnow), []);

  return (
    <canvas
      aria-hidden
      className="text-snow pointer-events-none fixed inset-0 z-50 size-full"
      ref={burst.attach}
    />
  );
};

/**
 * A light snow that goes on while it is on the page, for the pages a visitor
 * stops on (Sign-in, Sign-up, a dead end): on a canvas behind the page's
 * content, under its fields and text. Not under a reduced motion.
 */
export const SteadySnow = () => {
  useEffect(() => background.snowSteadily(), []);

  return (
    <canvas
      aria-hidden
      className="text-snow pointer-events-none fixed inset-0 -z-10 size-full"
      ref={background.attach}
    />
  );
};
