import { defineConfig } from "@inlang/paraglide-js";

export default defineConfig({
  cookieName: "language",
  emitTsDeclarations: true,
  outputStructure: "message-modules",
  strategy: ["cookie", "custom-link", "preferredLanguage", "baseLocale"],
});
