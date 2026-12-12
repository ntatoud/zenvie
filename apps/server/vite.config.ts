import { defineConfig } from "vite-plus";

import lint from "./oxlint.config.ts";

export default defineConfig({
  lint,
  run: {
    tasks: {
      "db:gen": {
        cache: false,
        command: "sh ../../scripts/db-gen.sh",
      },
      "db:migrate": {
        cache: false,
        command:
          "node --env-file-if-exists=../../.env src/modules/database/lib/migrate-main.ts",
        dependsOn: ["db:worktree"],
      },
      "db:seed": {
        cache: false,
        command: "node --env-file-if-exists=../../.env src/seed-main.ts",
        dependsOn: ["@zenvie/i18n#compile", "db:worktree"],
      },
      "db:worktree": {
        cache: false,
        command: "sh ../../scripts/worktree-database.sh",
      },
    },
  },
  test: {
    globalSetup: ["src/test/global-setup.ts"],
    isolate: false,
  },
});
