import { CamelCasePlugin } from "kysely";

import { postgres } from "@zenvie/effect-kysely/kysely";

import type { DB } from "#/modules/database/lib/db.gen.ts";

export const db = postgres<DB>({ plugins: [new CamelCasePlugin()] });
