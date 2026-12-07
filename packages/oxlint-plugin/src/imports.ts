import type { ESTree, Visitor } from "vite-plus/lint/plugins";

type Node = ESTree.Node;

const isString = (value: unknown): value is string => typeof value === "string";

const specifierOf = (source: Node | null) => {
  if (source?.type === "Literal" && isString(source.value)) {
    return source.value;
  }

  return source?.type === "TemplateLiteral"
    ? (source.quasis[0]?.value.cooked ?? undefined)
    : undefined;
};

export const forEachImport = (
  visit: (specifier: string, node: Node) => void
) => {
  const check = (node: Node, source: Node | null) => {
    const specifier = specifierOf(source);

    if (specifier !== undefined) {
      visit(specifier, source ?? node);
    }
  };

  return {
    ExportAllDeclaration: (node) => {
      check(node, node.source);
    },
    ExportNamedDeclaration: (node) => {
      check(node, node.source);
    },
    ImportDeclaration: (node) => {
      check(node, node.source);
    },
    ImportExpression: (node) => {
      check(node, node.source);
    },
    TSImportType: (node) => {
      check(node, node.source);
    },
  } satisfies Visitor;
};

export const isRelative = (specifier: string) =>
  specifier === "." ||
  specifier === ".." ||
  specifier.startsWith("./") ||
  specifier.startsWith("../");
