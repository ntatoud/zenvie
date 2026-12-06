/**
 * Refused as a taken Handle, so nothing tells a reserved one from a used one.
 * Server-only: the shared schema doesn't know it, and the seed inserts `admin`.
 */
const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  "admin",
  "administrator",
  "zenvie",
  "support",
  "help",
  "official",
  "team",
  "system",
  "root",
  "moderator",
  // A path under /friends, where the rest is a Friend's Handle.
  "circles",
]);

// The Handle schema already trimmed and lowercased it.
export const isReservedHandle = (handle: string): boolean =>
  RESERVED_HANDLES.has(handle);
