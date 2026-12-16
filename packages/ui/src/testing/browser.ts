import { playwright } from "vite-plus/test/browser-playwright";

/** Headless Chromium in English: by default it takes the Language of the machine, and the tests look for English words. */
export const testBrowser = {
  enabled: true,
  headless: true,
  instances: [{ browser: "chromium" as const }],
  provider: playwright({ contextOptions: { locale: "en-US" } }),
};
