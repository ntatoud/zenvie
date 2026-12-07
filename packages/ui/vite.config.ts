import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

export default defineConfig({
  plugins: [tailwindcss(), viteReact({ compiler: true })],
  test: {
    browser: {
      enabled: true,
      headless: true,
      instances: [{ browser: "chromium" }],
      provider: playwright(),
    },
    fileParallelism: false,
    include: ["src/**/*.test.{ts,tsx}"],
    sequence: { shuffle: true },
    setupFiles: ["src/styles/globals.css", "src/testing/setup.ts"],
  },
});
