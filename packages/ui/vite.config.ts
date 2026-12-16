import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

import { testBrowser } from "./src/testing/browser.ts";

export default defineConfig({
  plugins: [tailwindcss(), viteReact({ compiler: true })],
  test: {
    browser: testBrowser,
    fileParallelism: false,
    include: ["src/**/*.test.{ts,tsx}"],
    sequence: { shuffle: true },
    setupFiles: ["src/styles/globals.css", "src/testing/setup.ts"],
  },
});
