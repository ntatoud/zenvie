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
  readonly helpers?: string;
}

// The schema in `meta` has checked the shape already.
const isOptions = (value: unknown): value is Options =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const EXPORTED_NAME =
  /^export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+(?<name>[\w$]+)/gmu;

const exportsCache = new Map<string, ReadonlySet<string>>();

// `helpers` is a path from the repo root; the root is the nearest folder above
// the linted file that holds it, whatever the cwd.
const findUp = (from: string, path: string): string | undefined => {
  for (let dir = dirname(from); ; dir = dirname(dir)) {
    const candidate = join(dir, path);

    if (existsSync(candidate)) {
      return candidate;
    }

    if (dirname(dir) === dir) {
      return undefined;
    }
  }
};

const exportedNames = (file: string): ReadonlySet<string> => {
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

const calleeName = (callee: ESTree.Node): string | undefined => {
  if (callee.type === "Identifier") {
    return callee.name;
  }

  if (
    callee.type !== "MemberExpression" ||
    callee.property.type !== "Identifier"
  ) {
    return undefined;
  }

  const object = callee.object.type === "Identifier" ? callee.object.name : "";

  return `${object}.${callee.property.name}`;
};

const declaredNames = (statement: ESTree.Node): ESTree.Node[] => {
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
    const { calls = [], helpers } = isOptions(options) ? options : {};

    const helpersFile =
      helpers === undefined ? undefined : findUp(filename, helpers);

    if (helpersFile === filename) {
      return {};
    }

    const shared =
      helpersFile === undefined
        ? new Set<string>()
        : exportedNames(helpersFile);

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
          if (id.type === "Identifier" && shared.has(id.name)) {
            context.report({
              message: `\`${id.name}\` is a shared helper of ${helpers}: import it instead of declaring your own.`,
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
          helpers: { type: "string" },
        },
        type: "object",
      },
    ],
    type: "suggestion",
  },
});
