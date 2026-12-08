import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path/posix";

import { defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

interface Call {
  readonly pattern: string;
  readonly use: string;
}

interface Options {
  readonly calls?: readonly Call[];
  readonly helpers?: readonly string[];
}

const isOptions = (value: unknown): value is Options =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const EXPORTED_NAME =
  /^export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+(?<name>[\w$]+)/gmu;

const exportsCache = new Map<string, ReadonlySet<string>>();

const findUp = (from: string, path: string) => {
  let dir = dirname(from);

  while (!existsSync(join(dir, path)) && dirname(dir) !== dir) {
    dir = dirname(dir);
  }

  return existsSync(join(dir, path)) ? join(dir, path) : undefined;
};

const exportedNames = (file: string) => {
  const cached = exportsCache.get(file);

  if (cached) {
    return cached;
  }

  const names = new Set(
    [...readFileSync(file, "utf-8").matchAll(EXPORTED_NAME)].flatMap((match) =>
      match.groups?.name === undefined ? [] : [match.groups.name]
    )
  );

  exportsCache.set(file, names);

  return names;
};

const calleeName = (callee: ESTree.Node) => {
  if (callee.type === "Identifier") {
    return callee.name;
  }

  const object =
    callee.type === "MemberExpression" && callee.object.type === "Identifier"
      ? callee.object.name
      : "";

  return callee.type === "MemberExpression" &&
    callee.property.type === "Identifier"
    ? `${object}.${callee.property.name}`
    : undefined;
};

const declaredNames = (statement: ESTree.Node) => {
  const declaration =
    statement.type === "ExportNamedDeclaration"
      ? statement.declaration
      : statement;

  if (declaration?.type === "FunctionDeclaration" && declaration.id) {
    return [declaration.id];
  }

  if (declaration?.type === "VariableDeclaration") {
    return declaration.declarations.map((declarator) => declarator.id);
  }

  return [];
};

export const preferSharedHelpers = defineRule({
  create(context) {
    const filename = context.filename.replaceAll("\\", "/");
    const [options] = context.options;
    const { calls = [], helpers = [] } = isOptions(options) ? options : {};

    const helperFiles = helpers.flatMap((path) => {
      const file = findUp(filename, path);

      return file === undefined ? [] : [{ file, path }];
    });

    if (helperFiles.some(({ file }) => file === filename)) {
      return {};
    }

    const shared = new Map(
      helperFiles.flatMap(({ file, path }) =>
        [...exportedNames(file)].map((name) => [name, path] as const)
      )
    );

    const patterns = calls.map(({ pattern, use }) => ({
      pattern: new RegExp(pattern, "u"),
      use,
    }));

    return {
      CallExpression(node) {
        const name = calleeName(node.callee);

        if (name === undefined) {
          return;
        }

        const [first] = node.arguments;
        const text = `${name}(${first ? context.sourceCode.getText(first) : ""})`;
        const banned = patterns.find(({ pattern }) => pattern.test(text));

        if (banned) {
          context.report({
            message: `Use ${banned.use}, the shared helper, instead of \`${name}\`.`,
            node,
          });
        }
      },
      Program(program) {
        for (const id of program.body.flatMap(declaredNames)) {
          const path =
            id.type === "Identifier" ? shared.get(id.name) : undefined;

          if (id.type === "Identifier" && path !== undefined) {
            context.report({
              message: `\`${id.name}\` is a shared helper of ${path}: import it instead of declaring your own.`,
              node: id,
            });
          }
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Use the shared helper instead of a call it wraps, or a copy of it under the same name.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          calls: {
            items: {
              additionalProperties: false,
              properties: {
                pattern: { type: "string" },
                use: { type: "string" },
              },
              required: ["pattern", "use"],
              type: "object",
            },
            type: "array",
          },
          helpers: { items: { type: "string" }, type: "array" },
        },
        type: "object",
      },
    ],
    type: "suggestion",
  },
});
