import { Layer } from "effect";
import { HttpRouter } from "effect/http";

import { AppLayer } from "#/app.ts";
import { assertEnv } from "#/env.ts";
import { Database } from "#/modules/database/index.ts";
import { Emails } from "#/modules/emails/index.ts";
import { FileStore, PictureCopier } from "#/modules/files/index.ts";
import { lazyWebHandler } from "#/web-handler.ts";

assertEnv();

export const { handler, dispose } = lazyWebHandler(() =>
  HttpRouter.toWebHandler(
    AppLayer.pipe(
      Layer.provide([
        Database,
        Emails.layer,
        FileStore.layer,
        PictureCopier.layer,
      ])
    )
  )
);
