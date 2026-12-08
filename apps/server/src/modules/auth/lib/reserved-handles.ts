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
  "search",
]);

export const isReservedHandle = (handle: string) =>
  RESERVED_HANDLES.has(handle);
