import { createStart } from "@tanstack/react-start";

/**
 * No route renders on the server: it answers the document shell, and the
 * browser loads and renders every page (ADR 0020).
 */
export const startInstance = createStart(() => ({ defaultSsr: false }));
