import { Schema } from "effect";

import { CurrentPassword } from "#/auth/sign-in.ts";

export const DeleteMeInput = Schema.Struct({ password: CurrentPassword });
