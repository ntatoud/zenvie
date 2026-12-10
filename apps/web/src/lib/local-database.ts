import {
  createBrowserWASQLitePersistence,
  openBrowserWASQLiteOPFSDatabase,
} from "@tanstack/browser-db-sqlite-persistence";
import type {
  BrowserWASQLiteDatabase,
  PersistedCollectionPersistence,
} from "@tanstack/browser-db-sqlite-persistence";
import type { QueryClient } from "@tanstack/react-query";
import { Deferred, Duration, Effect, Option, Schema } from "effect";

import { User } from "@zenvie/contracts/auth/current-user";

import { erasePictureCache, openPictureCache } from "#/lib/picture-cache.ts";

const DATABASE_NAME = "zenvie-copy.sqlite";

/**
 * The shape of the rows the copy keeps. Raise it when a collection's rows
 * change shape: a copy saved under another version is erased on load.
 */
export const COPY_SCHEMA_VERSION = 1;

const LIFETIME_DAYS = 7;

const MAX_AGE_MS = Duration.toMillis(Duration.days(LIFETIME_DAYS));

const ERASED_CHANNEL = "zenvie-local-copy";

const Label = Schema.Struct({
  owner: Schema.String,
  schemaVersion: Schema.Number,
  signedInUser: Schema.optional(User),
  synced: Schema.optional(Schema.Array(Schema.String)),
  syncedAt: Schema.Number,
});

const decodeLabel = Schema.decodeUnknownOption(Schema.fromJsonString(Label));

const encodeLabel = Schema.encodeSync(Schema.fromJsonString(Label));

interface OpenCopy {
  readonly channel: BroadcastChannel | undefined;
  readonly held: HeldDatabase | null;
  readonly name: string;
  readonly owner: string;
  readonly persistence: PersistedCollectionPersistence | undefined;
  readonly schemaVersion: number;
}

interface HeldDatabase {
  readonly database: BrowserWASQLiteDatabase;
  readonly release: () => void;
}

interface LocalCopyOptions {
  readonly name?: string;
  readonly schemaVersion?: number;
}

const copies = new WeakMap<QueryClient, OpenCopy>();
const opening = new WeakMap<QueryClient, Promise<void>>();
const erasers = new WeakMap<QueryClient, (() => Promise<void>)[]>();

const labelKey = (name: string) => `${name}:label`;

// WARNING: wa-sqlite refuses a path over 64 characters, `-journal` included.
const fileOf = (name: string, owner: string) =>
  `${owner.replaceAll("-", "")}-${name}`;

const getItem = Option.liftThrowable((key: string) =>
  localStorage.getItem(key)
);

const readLabel = (name: string) =>
  Option.getOrUndefined(Option.flatMap(getItem(labelKey(name)), decodeLabel));

const writeLabel = (name: string, label: typeof Label.Type) => {
  localStorage.setItem(labelKey(name), encodeLabel(label));
};

const removeLabel = (name: string) => {
  try {
    localStorage.removeItem(labelKey(name));
  } catch {
    // WARNING: storage refused, so no label was written and no copy opened.
  }
};

const isNotFound = Schema.is(
  Schema.Struct({ name: Schema.Literal("NotFoundError") })
);

const deleteFiles = async (name: string) => {
  try {
    const root = await navigator.storage.getDirectory();

    const removed = await Promise.all(
      ["", "-journal", "-wal"].map(async (suffix) => {
        try {
          await root.removeEntry(`${name}${suffix}`);

          return true;
        } catch (error) {
          return isNotFound(error);
        }
      })
    );

    return removed.every(Boolean);
  } catch {
    return false;
  }
};

const isFresh = (
  label: typeof Label.Type | undefined,
  owner: string,
  schemaVersion: number
) =>
  label !== undefined &&
  label.owner === owner &&
  label.schemaVersion === schemaVersion &&
  Date.now() - label.syncedAt <= MAX_AGE_MS;

const holdDevice = async (name: string) => {
  const held = Effect.runSync(Deferred.make<(() => void) | null>());
  const released = Effect.runSync(Deferred.make<undefined>());

  const settle = (value: (() => void) | null) => {
    Effect.runSync(Deferred.succeed(held, value));
  };

  navigator.locks
    .request(`${name}:lock`, { ifAvailable: true }, async (lock) => {
      if (lock === null) {
        settle(null);

        return;
      }

      settle(() => {
        Effect.runSync(Deferred.succeed(released, undefined));
      });
      await Effect.runPromise(Deferred.await(released));
    })
    .catch(() => {
      settle(null);
    });

  return await Effect.runPromise(Deferred.await(held));
};

const openHeldDatabase = async (
  name: string,
  owner: string,
  schemaVersion: number
) => {
  const label = readLabel(name);
  const fresh = isFresh(label, owner, schemaVersion);

  if (!fresh) {
    removeLabel(name);
    await erasePictureCache();

    if (label !== undefined && label.owner !== owner) {
      await deleteFiles(fileOf(name, label.owner));
    }

    if (!(await deleteFiles(fileOf(name, owner)))) {
      return null;
    }
  }

  try {
    const database = await openBrowserWASQLiteOPFSDatabase({
      databaseName: fileOf(name, owner),
    });

    writeLabel(
      name,
      fresh && label !== undefined
        ? label
        : { owner, schemaVersion, syncedAt: Date.now() }
    );
    openPictureCache();

    return database;
  } catch {
    return null;
  }
};

// WARNING: two tabs writing one SQLite file on OPFS stall, so only the lock holder opens it.
const openDatabase = async (
  name: string,
  owner: string,
  schemaVersion: number
) => {
  let release: (() => void) | null = null;

  try {
    release = await holdDevice(name);
  } catch {
    return null;
  }

  if (release === null) {
    return null;
  }

  const database = await openHeldDatabase(name, owner, schemaVersion);

  if (database === null) {
    release();

    return null;
  }

  const held: HeldDatabase = { database, release };

  return held;
};

const openChannel = () =>
  typeof BroadcastChannel === "undefined"
    ? undefined
    : new BroadcastChannel(ERASED_CHANNEL);

const ErasedMessage = Schema.Struct({ name: Schema.String });

const isErasedMessage = Schema.is(ErasedMessage);

const announceErased = (
  name: string,
  copy: { readonly channel: BroadcastChannel | undefined }
) => {
  copy.channel?.postMessage(ErasedMessage.make({ name }));
  copy.channel?.close();
};

/**
 * Erases `queryClient`'s collections and its User's copy on the device. While
 * the label still names that User (or, with no copy here, any User), it goes
 * too and other tabs follow; a copy without a label is erased before it opens.
 */
export const eraseLocalCopy = async (
  queryClient: QueryClient,
  { name = DATABASE_NAME }: { readonly name?: string } = {}
) => {
  const copy = copies.get(queryClient);
  const all = erasers.get(queryClient) ?? [];
  const stored = copy?.name ?? name;
  const labelOwner = readLabel(stored)?.owner;
  const owner = copy?.owner ?? labelOwner;
  const current = labelOwner !== undefined && labelOwner === owner;

  copies.delete(queryClient);
  erasers.delete(queryClient);

  if (current) {
    removeLabel(stored);
    await erasePictureCache();
    announceErased(stored, copy ?? { channel: openChannel() });
  } else {
    copy?.channel?.close();
  }

  await Promise.all(
    all.map(async (erase) => {
      await erase();
    })
  );

  await copy?.held?.database.close?.();

  if (owner !== undefined) {
    await deleteFiles(fileOf(stored, owner));
  }

  copy?.held?.release();
};

/** Closes `queryClient`'s copy and keeps it on the device, as leaving the page does. */
export const closeLocalCopy = async (queryClient: QueryClient) => {
  const copy = copies.get(queryClient);

  copies.delete(queryClient);
  copy?.channel?.close();
  await copy?.held?.database.close?.();
  copy?.held?.release();
};

/**
 * Opens `owner`'s copy for `queryClient` in SQLite on OPFS (ADR 0019), first
 * erasing one of another User, of another `schemaVersion` or not synced for 7
 * days. Without OPFS the collections stay in memory. `name` isolates a test.
 */
export const openLocalCopy = async (
  queryClient: QueryClient,
  owner: string,
  {
    name = DATABASE_NAME,
    schemaVersion = COPY_SCHEMA_VERSION,
  }: LocalCopyOptions = {}
) => {
  const pending = opening.get(queryClient);

  if (pending !== undefined) {
    await pending;
  }

  if (copies.get(queryClient)?.owner === owner) {
    return;
  }

  const open = async () => {
    if (copies.has(queryClient)) {
      await eraseLocalCopy(queryClient);
    }

    const held = await openDatabase(name, owner, schemaVersion);

    copies.set(queryClient, {
      channel: openChannel(),
      held,
      name,
      owner,
      persistence:
        held === null
          ? undefined
          : createBrowserWASQLitePersistence({ database: held.database }),
      schemaVersion,
    });
  };

  const opened = open();
  opening.set(queryClient, opened);

  try {
    await opened;
  } finally {
    opening.delete(queryClient);
  }
};

/** Where a collection of `queryClient` saves its rows, `undefined` to keep them in memory. */
export const localPersistence = (queryClient: QueryClient) =>
  copies.get(queryClient)?.persistence;

const relabel = (
  queryClient: QueryClient,
  change: (label: typeof Label.Type) => typeof Label.Type
) => {
  const copy = copies.get(queryClient);
  const label = copy === undefined ? undefined : readLabel(copy.name);

  if (
    copy === undefined ||
    copy.held === null ||
    label === undefined ||
    label.owner !== copy.owner
  ) {
    return;
  }

  try {
    writeLabel(copy.name, change(label));
  } catch {
    // WARNING: the label keeps its last value: the copy expires sooner, or opens without its signed-in User.
  }
};

/**
 * Records a successful sync of the collection saved under `id`: the copy
 * lives 7 days from the last one.
 */
export const markSynced = (queryClient: QueryClient, id: string) => {
  relabel(queryClient, (label) => {
    const synced = label.synced ?? [];

    return {
      ...label,
      synced: synced.includes(id) ? synced : [...synced, id],
      syncedAt: Date.now(),
    };
  });
};

/**
 * Whether the collection saved under `id` synced once into `queryClient`'s
 * copy: its rows on the device, even none, are the last ones the server gave.
 */
export const wasSynced = (queryClient: QueryClient, id: string) => {
  const copy = copies.get(queryClient);
  const label = copy === undefined ? undefined : readLabel(copy.name);

  return (
    copy !== undefined &&
    label?.owner === copy.owner &&
    (label.synced?.includes(id) ?? false)
  );
};

/**
 * Keeps the signed-in `user` with `queryClient`'s copy on the device, erased
 * with it, for a load with no network.
 */
export const keepSignedInUser = (
  queryClient: QueryClient,
  user: typeof User.Type
) => {
  relabel(queryClient, (label) => ({ ...label, signedInUser: user }));
};

/**
 * The User `keepSignedInUser` kept with the device's copy, while the next load
 * would open that copy: of this `schemaVersion`, synced within 7 days.
 */
export const signedInUserOffline = ({
  name = DATABASE_NAME,
  schemaVersion = COPY_SCHEMA_VERSION,
}: LocalCopyOptions = {}) => {
  const label = readLabel(name);

  return label !== undefined && isFresh(label, label.owner, schemaVersion)
    ? label.signedInUser
    : undefined;
};

const onEraseLocalCopy = (
  queryClient: QueryClient,
  erase: () => Promise<void>
) => {
  erasers.set(queryClient, [...(erasers.get(queryClient) ?? []), erase]);
};

/**
 * Calls `listener` when another tab erases the copy (a Sign-out, another
 * User signing in), so this one follows. Returns the unsubscribe.
 */
export const onLocalCopyErasedElsewhere = (
  queryClient: QueryClient,
  listener: () => void
) => {
  const copy = copies.get(queryClient);

  const onMessage = ({ data }: MessageEvent<unknown>) => {
    if (isErasedMessage(data) && data.name === copy?.name) {
      listener();
    }
  };

  copy?.channel?.addEventListener("message", onMessage);

  return () => {
    copy?.channel?.removeEventListener("message", onMessage);
  };
};

/**
 * Opens the signed-in User's copy, or erases the stored one when the load
 * found the Session ended (`owner` is `null`).
 */
export const followSession = async (
  queryClient: QueryClient,
  owner: string | null,
  options: LocalCopyOptions = {}
) => {
  await (owner === null
    ? eraseLocalCopy(queryClient, options)
    : openLocalCopy(queryClient, owner, options));
};

/**
 * Creates a collection once per `queryClient` and `key`, and drops it when
 * `eraseLocalCopy` erases the client's copy, so a later call creates it anew.
 * `keyOf` names a `key` that is not a primitive, as a `Map` compares by identity.
 */
export const collectionPerClient = <
  Key,
  Kept extends {
    readonly cleanup: (options: {
      readonly dependents: boolean;
    }) => Promise<void>;
  },
>(
  make: (queryClient: QueryClient, key: Key) => Kept,
  keyOf: (key: Key) => Key | string = (key) => key
) => {
  const collections = new WeakMap<QueryClient, Map<Key | string, Kept>>();

  return (queryClient: QueryClient, key: Key) => {
    const kept = collections.get(queryClient) ?? new Map<Key | string, Kept>();
    collections.set(queryClient, kept);
    const name = keyOf(key);
    const existing = kept.get(name);

    if (existing !== undefined) {
      return existing;
    }

    const created = make(queryClient, key);
    kept.set(name, created);
    onEraseLocalCopy(queryClient, async () => {
      kept.delete(name);
      await created.cleanup({ dependents: true });
    });

    return created;
  };
};
