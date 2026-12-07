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

const srcOf = (path: string) => SRC.exec(path)?.groups?.src;

const locate = (path: string) => {
  const { module, rest } = MODULE_FILE.exec(path)?.groups ?? {};

  return module === undefined || rest === undefined
    ? undefined
    : { module, rest };
};

const resolve = (specifier: string, filename: string, src: string) => {
  if (specifier.startsWith("#/")) {
    return join(src, specifier.slice(2));
  }

  return isRelative(specifier) ? join(dirname(filename), specifier) : undefined;
};

const isAllowed = (from: Location | undefined, to: Location) => {
  if (INDEX.test(to.rest)) {
    return true;
  }

  return from?.module === to.module;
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
        "Use a module of src/modules through its index.ts, from other modules and from the rest of src alike. Its other files are hidden from every other module.",
    },
    type: "problem",
  },
});
