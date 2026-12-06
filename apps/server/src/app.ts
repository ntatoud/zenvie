import { Layer } from "effect";
import { HttpServer } from "effect/http";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";

import { Api } from "@zenvie/contracts/api";

import {
  AuthenticatedLive,
  AuthModule,
  withAuth,
} from "#/modules/auth/index.ts";
import { CirclesModule } from "#/modules/circles/index.ts";
import { FeatureFlagsModule } from "#/modules/feature-flags/index.ts";
import { FeedbackModule } from "#/modules/feedback/index.ts";
import { FriendsModule } from "#/modules/friends/index.ts";
import { MeModule } from "#/modules/me/index.ts";
import { NotificationsModule } from "#/modules/notifications/index.ts";
import { ProfilePicturesModule } from "#/modules/profile-pictures/index.ts";
import { SystemModule } from "#/modules/system/index.ts";
import { UsersModule } from "#/modules/users/index.ts";
import { WishlistsModule } from "#/modules/wishlists/index.ts";

const ApiRoutes = HttpApiBuilder.layer(Api, {
  openapiPath: "/api/openapi.json",
}).pipe(
  Layer.provide([
    SystemModule,
    WishlistsModule,
    AuthModule,
    MeModule,
    UsersModule,
    FriendsModule,
    CirclesModule,
    FeatureFlagsModule,
    ProfilePicturesModule,
    FeedbackModule,
    NotificationsModule,
  ]),
  Layer.provide(AuthenticatedLive),
  withAuth
);

const DocsRoute = HttpApiScalar.layerCdn(Api, { path: "/api/docs" });

// Needs a SqlClient and `Emails`: `handler.ts` provides Postgres and the real
// `Emails`, the tests PGlite and a fake that records emails. Reads `Env`
// (APP_URL).
export const AppLayer = Layer.mergeAll(ApiRoutes, DocsRoute).pipe(
  Layer.provide(HttpServer.layerServices)
);
