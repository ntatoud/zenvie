import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Plugin } from "vite-plus";

const FUNCTIONS_DIR = ".netlify/v1/functions";

const functionSource = (
  serverEntry: string
) => `import { sweepPictures } from "${serverEntry}";

export default async (_request, context) => {
  await sweepPictures(context.deploy.context);
};

export const config = { name: "Picture sweep", schedule: "@weekly" };
`;

/**
 * Writes the weekly picture sweep (ADR 0017) as a Netlify scheduled function
 * beside the server's: it imports `sweepPictures` from the same server bundle,
 * since Netlify's own bundler ships a workspace import without its packages.
 */
export const pictureSweepFunction = () =>
  ({
    apply: "build",
    applyToEnvironment: ({ name }) => name === "ssr",
    name: "zenvie:picture-sweep-function",
    async writeBundle(_options, bundle) {
      const entry = Object.values(bundle).find(
        (chunk) => chunk.type === "chunk" && chunk.isEntry
      );

      if (entry === undefined) {
        throw new Error("The server bundle has no entry for the picture sweep");
      }

      const functions = path.join(this.environment.config.root, FUNCTIONS_DIR);

      const serverEntry = path
        .relative(
          functions,
          path.join(this.environment.config.build.outDir, entry.fileName)
        )
        .split(path.sep)
        .join("/");

      await mkdir(functions, { recursive: true });
      await writeFile(
        path.join(functions, "sweep-pictures.mjs"),
        functionSource(serverEntry)
      );
    },
  }) satisfies Plugin;
