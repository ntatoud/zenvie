import { defineRule } from "vite-plus/lint/plugins";

export const inferredServices = defineRule({
  create(context) {
    return {
      CallExpression(node) {
        const { callee, typeArguments } = node;

        const isService =
          callee.type === "MemberExpression" &&
          callee.object.type === "Identifier" &&
          callee.object.name === "Context" &&
          callee.property.type === "Identifier" &&
          callee.property.name === "Service";

        if (isService && (typeArguments?.params.length ?? 0) > 1) {
          context.report({
            message:
              "Infer the service's type from its make: `Context.Service<X>()(id, { make })`, with the parameters typed inline.",
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "A service takes its type from its make effect, not an interface written out next to it.",
    },
    type: "suggestion",
  },
});
