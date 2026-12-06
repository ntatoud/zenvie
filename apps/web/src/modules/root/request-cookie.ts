import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

export const requestCookie = createIsomorphicFn()
  .server(() => getRequest().headers.get("cookie"))
  .client(() => null);
