import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

import { testBrowser } from "@zenvie/ui/testing/browser";

export default defineConfig({
  plugins: [tailwindcss(), viteReact({ compiler: true })],
  test: {
    browser: testBrowser,
    fileParallelism: false,
    include: ["src/**/*.test.tsx"],
    sequence: { shuffle: true },
    setupFiles: ["@zenvie/ui/globals.css"],
  },
});
