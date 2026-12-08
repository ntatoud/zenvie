import { defineConfig } from "vite-plus";

import lint from "./oxlint.config.ts";

export default defineConfig({
  lint,
  run: {
    tasks: {
      "db:gen": {
        cache: false,
        command: "kysely-codegen --env-file ../../.env",
        dependsOn: ["db:migrate"],
      },
      "db:migrate": {
        cache: false,
        command:
          "node --env-file-if-exists=../../.env src/modules/database/lib/migrate-main.ts",
      },
      "db:seed": {
        cache: false,
        command: "node --env-file-if-exists=../../.env src/seed-main.ts",
        dependsOn: ["@zenvie/i18n#compile"],
      },
      "wish-pictures:copy-image-urls": {
        cache: false,
        command:
          "node --env-file-if-exists=../../.env src/copy-image-urls-main.ts",
      },
    },
  },
  test: {
    globalSetup: ["src/test/global-setup.ts"],
    isolate: false,
  },
});
