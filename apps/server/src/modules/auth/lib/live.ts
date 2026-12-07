import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import { EmailDelivery, Password } from "@yielded/auth";
import { Effect, Layer } from "effect";

import { AppAuth } from "#/modules/auth/lib/auth.ts";
import { NewPasswordLive, NotOfferedLive } from "#/modules/auth/lib/policy.ts";
import { ResetEmailLive } from "#/modules/auth/lib/reset-email.ts";
import { Persistence, storage } from "#/modules/auth/lib/storage.ts";
import {
  ProvisioningLive,
  SessionClaimsLive,
} from "#/modules/auth/lib/users.ts";

const CryptoLive = Layer.merge(NodeCrypto.layer, Password.KdfAdmission.layer());

const StorageLive = Persistence.layer.pipe(
  Layer.provide(ProvisioningLive),
  Layer.provideMerge(Persistence.Config.layer(storage))
);

/**
 * yielded's Auth service on the SqlClient in context, sending Reset emails
 * through `resetEmails`.
 */
const authLive = <ROut, E, R>(resetEmails: Layer.Layer<ROut, E, R>) =>
  AppAuth.layer.pipe(
    Layer.provide([SessionClaimsLive, NewPasswordLive]),
    Layer.provide([NotOfferedLive, resetEmails]),
    Layer.provide(StorageLive),
    Layer.provideMerge(Password.PasswordHashing.layer()),
    Layer.provide(CryptoLive)
  );

/** yielded's Auth service as the server runs it: Reset emails go out. */
export const AuthLive = authLive(ResetEmailLive);

/**
 * yielded's Auth service for a script (the seed), which serves no request: it
 * sends no Reset email, so it needs neither `Emails` nor `AppUrl`.
 */
export const ScriptAuthLive = authLive(
  Layer.succeed(EmailDelivery.EmailDelivery, {
    send: () => Effect.fail(EmailDelivery.EmailNotAccepted.make({})),
  })
);
