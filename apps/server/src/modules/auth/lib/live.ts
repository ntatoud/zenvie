import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import { Password } from "@yielded/auth";
import { Layer } from "effect";

import { AppAuth } from "#/modules/auth/lib/auth.ts";
import { NewPasswordLive, NotOfferedLive } from "#/modules/auth/lib/policy.ts";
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

export const AuthLive = AppAuth.layer.pipe(
  Layer.provide([SessionClaimsLive, NewPasswordLive]),
  Layer.provide(NotOfferedLive),
  Layer.provide(StorageLive),
  Layer.provideMerge(Password.PasswordHashing.layer()),
  Layer.provide(CryptoLive)
);
