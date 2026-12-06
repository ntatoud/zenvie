import { GiftMark } from "@zenvie/brand/logo";

import { WinterScenery } from "#/modules/easter-egg/christmas/winter-scenery.tsx";

/** Where each gift sits, how big, and how it leans. */
const GIFTS = [
  "top-1/12 left-1/12 text-5xl -rotate-12",
  "top-1/5 right-1/10 text-7xl rotate-12",
  "top-1/2 left-1/20 text-4xl rotate-6",
  "bottom-1/6 right-1/12 text-5xl -rotate-6",
  "bottom-1/12 left-1/4 text-6xl rotate-12",
] as const;

/**
 * Gifts show from `sm` only: on a phone they would sit behind the fields. It
 * fills the nearest positioned ancestor, under its content (which `isolate`s it).
 */
export const Backdrop = () => (
  <div
    aria-hidden
    className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
  >
    <div className="bg-logo-bow/10 absolute -top-32 -left-32 size-96 rounded-full blur-3xl" />
    <div className="bg-logo-box/5 absolute -right-32 -bottom-32 size-96 rounded-full blur-3xl" />
    <WinterScenery bank />
    {GIFTS.map((gift) => (
      <GiftMark
        className={`absolute hidden opacity-10 sm:block ${gift}`}
        key={gift}
      />
    ))}
  </div>
);
