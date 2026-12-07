import { SteadySnow } from "#/modules/easter-egg/christmas/snowfall.tsx";

const BANK =
  "M0 18C40 10 80 16 120 14S200 6 250 12 330 16 360 11 390 10 400 12V40H0Z";

const BANK_SHADE =
  "M0 16C40 8 80 14 120 12S200 4 250 10 330 14 360 9 390 8 400 10V40H0Z";

const SnowBank = () => (
  <svg
    aria-hidden
    className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full sm:h-20"
    preserveAspectRatio="none"
    viewBox="0 0 400 40"
  >
    <path className="fill-snow" d={BANK_SHADE} />
    <path className="fill-candy" d={BANK} />
  </svg>
);

/**
 * The winter of a page a visitor stops on: a light snow that goes on, and,
 * with `bank`, snow lying along the bottom of what it fills. Loaded only with
 * the Christmas theme (`WinterScenery`).
 */
const Winter = ({ bank }: { readonly bank: boolean }) => (
  <>
    <SteadySnow />
    {bank ? <SnowBank /> : null}
  </>
);

export default Winter;
