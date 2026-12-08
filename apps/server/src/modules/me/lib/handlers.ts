import { Effect } from "effect";
import { HttpEffect, HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { Api } from "@zenvie/contracts/api";
import { CurrentUser } from "@zenvie/contracts/auth/current-user";
import { dataExportFileName } from "@zenvie/contracts/auth/data-export";
import type { DataExport } from "@zenvie/contracts/auth/data-export";

import { Users } from "#/modules/auth/index.ts";
import { Me } from "#/modules/me/lib/service.ts";
import { ProfilePictures } from "#/modules/profile-pictures/index.ts";

const downloadAs = (dataExport: typeof DataExport.Type) =>
  HttpEffect.appendPreResponseHandler((_request, response) =>
    Effect.succeed(
      HttpServerResponse.setHeader(
        response,
        "content-disposition",
        `attachment; filename="${dataExportFileName(dataExport)}"`
      )
    )
  );

export const MeHandlers = HttpApiBuilder.group(
  Api,
  "me",
  Effect.fn(function* MeHandlers(handlers) {
    const users = yield* Users;
    const me = yield* Me;
    const pictures = yield* ProfilePictures;

    return handlers.handleAll({
      changeDisplayName: ({ payload }) =>
        CurrentUser.use(({ id }) =>
          users.changeDisplayName(id, payload.displayName)
        ),
      changeHandle: ({ payload }) =>
        CurrentUser.use(({ id }) => users.changeHandle(id, payload.handle)),
      delete: ({ payload }) =>
        CurrentUser.use((user) => me.deleteMe(user, payload.password)),
      export: ({ payload }) =>
        CurrentUser.use((user) => me.exportMyData(user, payload.password)).pipe(
          Effect.tap(downloadAs)
        ),
      findableByName: () =>
        CurrentUser.use(({ id }) => me.findableByNameOf(id)),
      get: () => Effect.service(CurrentUser),
      removePicture: () => CurrentUser.use(({ id }) => pictures.remove(id)),
      setFindableByName: ({ payload }) =>
        CurrentUser.use(({ id }) =>
          me.setFindableByName(id, payload.findableByName)
        ),
      setPicture: ({ payload }) =>
        CurrentUser.use(({ id }) => pictures.set(id, payload)),
    });
  })
);
