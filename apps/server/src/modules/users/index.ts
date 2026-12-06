import { Layer } from "effect";

import { UsersHandlers } from "#/modules/users/lib/handlers.ts";
import { Users } from "#/modules/users/lib/service.ts";

export const UsersModule = UsersHandlers.pipe(Layer.provide(Users.layer));
