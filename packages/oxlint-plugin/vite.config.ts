import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    environment: "node",
    // RuleTester registers its cases on the global describe and it.
    globals: true,
    include: ["src/**/*.test.ts"],
  },
});
