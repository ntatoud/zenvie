import { Schema as AuthSchema } from "@yielded/auth";
import { AuthPersistence } from "@yielded/auth-persistence";
import { Effect } from "effect";

import { AppAuth, signInRequirement } from "#/modules/auth/lib/auth.ts";

export const Persistence = AuthPersistence.make(AppAuth);

const users = AuthPersistence.table({
  columns: {
    enabled: { name: "enabled", type: "boolean" },
    id: { name: "id", type: "text" },
    securityRevision: { name: "auth_revision", type: "text" },
  },
  name: "users",
  unique: [["id"]],
});

export const storage = Persistence.managed({
  prefix: "auth",
  subjects: {
    activeValue: true,
    id: "id",
    idCodec: AuthSchema.SubjectId,
    requirements: () => Effect.succeed(signInRequirement),
    securityRevision: "securityRevision",
    status: "enabled",
    table: users,
  },
});
