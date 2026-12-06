/**
 * `Database` runs no migration; the build does, through `MigratedDatabase`
 * (ADR 0014).
 */
export {
  Database,
  DatabaseUnreachable,
  MigratedDatabase,
} from "#/modules/database/lib/client.ts";

export { db } from "#/modules/database/lib/db.ts";

export { migrate } from "#/modules/database/lib/migrations.ts";

export { inTransaction } from "#/modules/database/lib/transaction.ts";

export { makeCountOf } from "#/modules/database/lib/count-of.ts";

export { makeLockUser } from "#/modules/database/lib/lock-user.ts";

export {
  countColumn,
  makeCountRows,
} from "#/modules/database/lib/count-rows.ts";

export { nameTransforms } from "#/modules/database/lib/names.ts";

export { replaceDataOnce } from "#/modules/database/lib/replace-data.ts";

export {
  FriendNameRow,
  groupBy,
  toFriendName,
} from "#/modules/database/lib/group-by.ts";
