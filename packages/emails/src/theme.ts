import { pixelBasedPreset } from "react-email";
import type { TailwindConfig } from "react-email";

import { LIGHT_COLORS } from "@zenvie/brand/light-colors";

/**
 * The light theme of `@zenvie/brand` for `<Tailwind>`. The pixel preset swaps
 * `rem` for `px`, which some clients size wrongly.
 */
export const emailTheme: TailwindConfig = {
  presets: [pixelBasedPreset],
  theme: {
    extend: {
      colors: LIGHT_COLORS,
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Helvetica",
          "Arial",
          "sans-serif",
        ],
      },
    },
  },
};
