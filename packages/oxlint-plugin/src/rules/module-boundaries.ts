import { dirname, join } from "node:path/posix";

import { defineRule } from "vite-plus/lint/plugins";

import { forEachImport, isRelative } from "#/imports.ts";

interface Location {
  readonly module: string;
  readonly rest: string;
}

const SRC = /^(?<src>.*\/src)\//u;
const MODULE_FILE = /^.*\/src\/modules\/(?<module>[^/]+)\/(?<rest>.+)$/u;
const INDEX = /^index(?:\.tsx?)?$/u;

const srcOf = (path: string): string | undefined => SRC.exec(path)?.groups?.src;

const locate = (path: string): Location | undefined => {
  const { module, rest } = MODULE_FILE.exec(path)?.groups ?? {};

  if (module === undefined || rest === undefined) {
    return undefined;
  }

  return { module, rest };
};

const resolve = (
  specifier: string,
  filename: string,
  src: string
): string | undefined => {
  if (specifier.startsWith("#/")) {
    return join(src, specifier.slice(2));
  }

  if (isRelative(specifier)) {
    return join(dirname(filename), specifier);
  }

  return undefined;
};

/**
 * A module is open through its index.ts only. Its own files reach anything in
 * it; the testing module also reaches another module's lib/, to make state no
 * interface can make.
 */
const isAllowed = (from: Location | undefined, to: Location): boolean => {
  if (INDEX.test(to.rest)) {
    return true;
  }

  if (from?.module === to.module) {
    return true;
  }

  return from?.module === "testing" && to.rest.startsWith("lib/");
};

export const moduleBoundaries = defineRule({
  create(context) {
    const filename = context.filename.replaceAll("\\", "/");
    const src = srcOf(filename);

    if (src === undefined) {
      return {};
    }

    const from = locate(filename);

    return forEachImport((specifier, node) => {
      const target = resolve(specifier, filename, src);
      const to = target === undefined ? undefined : locate(target);

      if (to === undefined || isAllowed(from, to)) {
        return;
      }

      context.report({
        message: `Import another module through its index.ts (#/modules/${to.module}/index.ts), not its internals.`,
        node,
      });
    });
  },
  meta: {
    docs: {
      description:
        "Use a module of src/modules through its index.ts, from other modules and from the rest of src alike. Its other files are hidden from all but the testing module, which may reach a lib/.",
    },
    type: "problem",
  },
});
