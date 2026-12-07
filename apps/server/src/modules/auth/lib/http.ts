import { Http } from "@yielded/auth";
import { Effect } from "effect";

import { AppUrl } from "#/env.ts";
import { AppAuth } from "#/modules/auth/lib/auth.ts";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const isLoopbackHttp = (url: URL) =>
  url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);

/** The HTTP boundary of yielded: its routes, cookies, Origin and CSRF checks. */
export const AuthHttp = AppUrl.pipe(
  Effect.map((appUrl) =>
    Http.make(AppAuth, {
      cookie: { secure: !isLoopbackHttp(appUrl) },
      origin: appUrl.origin,
    })
  )
);
