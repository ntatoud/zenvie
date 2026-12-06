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
  "circles",
]);

export const isReservedHandle = (handle: string): boolean =>
  RESERVED_HANDLES.has(handle);
