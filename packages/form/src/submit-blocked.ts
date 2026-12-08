import { createContext } from "react";

/**
 * Why no form may submit now, `null` when one may. The app provides it (the
 * reason a write cannot run offline); a form's submit button shows it and
 * stays disabled, and the form refuses its submit keys.
 */
export const SubmitBlocked = createContext<string | null>(null);
