import {
  BrowserCollectionCoordinator,
  createBrowserWASQLitePersistence,
  openBrowserWASQLiteOPFSDatabase,
} from "@tanstack/browser-db-sqlite-persistence";
import type {
  BrowserWASQLiteDatabase,
  PersistedCollectionPersistence,
} from "@tanstack/browser-db-sqlite-persistence";
import type { QueryClient } from "@tanstack/react-query";
import { Duration, Option, Schema } from "effect";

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
  syncedAt: Schema.Number,
});

const decodeLabel = Schema.decodeUnknownOption(Schema.fromJsonString(Label));

interface OpenCopy {
  readonly channel: BroadcastChannel | undefined;
  readonly coordinator: BrowserCollectionCoordinator | undefined;
  readonly database: BrowserWASQLiteDatabase | null;
  readonly name: string;
  readonly owner: string;
  readonly persistence: PersistedCollectionPersistence | undefined;
  readonly schemaVersion: number;
}

const copies = new WeakMap<QueryClient, OpenCopy>();
const opening = new WeakMap<QueryClient, Promise<void>>();
const erasers = new WeakMap<QueryClient, (() => Promise<void>)[]>();

const labelKey = (name: string) => `${name}:label`;

const getItem = Option.liftThrowable((key: string) =>
  localStorage.getItem(key)
);

const readLabel = (name: string) =>
  Option.getOrUndefined(Option.flatMap(getItem(labelKey(name)), decodeLabel));

const writeLabel = (name: string, label: typeof Label.Type) => {
  localStorage.setItem(labelKey(name), JSON.stringify(label));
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
): label is typeof Label.Type =>
  label !== undefined &&
  label.owner === owner &&
  label.schemaVersion === schemaVersion &&
  Date.now() - label.syncedAt <= MAX_AGE_MS;

const openDatabase = async (
  name: string,
  owner: string,
  schemaVersion: number
) => {
  const label = readLabel(name);

  if (!isFresh(label, owner, schemaVersion)) {
    removeLabel(name);

    if (!(await deleteFiles(name))) {
      return null;
    }
  }

  try {
    const database = await openBrowserWASQLiteOPFSDatabase({
      databaseName: name,
    });

    writeLabel(name, {
      owner,
      schemaVersion,
      syncedAt: isFresh(label, owner, schemaVersion)
        ? label.syncedAt
        : Date.now(),
    });

    return database;
  } catch {
    return null;
  }
};

const openChannel = () =>
  typeof BroadcastChannel === "undefined"
    ? undefined
    : new BroadcastChannel(ERASED_CHANNEL);

/**
 * Erases `queryClient`'s collections and the device's copy, and tells other
 * tabs to follow. The label goes first: a copy without one is erased before
 * it opens again, even if its files outlive this erase.
 */
export const eraseLocalCopy = async (queryClient: QueryClient) => {
  const copy = copies.get(queryClient);
  const all = erasers.get(queryClient) ?? [];

  copies.delete(queryClient);
  erasers.delete(queryClient);

  if (copy !== undefined) {
    removeLabel(copy.name);
    copy.channel?.postMessage("erased");
    copy.channel?.close();
  }

  await Promise.all(
    all.map(async (erase) => {
      await erase();
    })
  );

  if (copy === undefined || copy.database === null) {
    return;
  }

  copy.coordinator?.dispose();
  await copy.database.close?.();
  await deleteFiles(copy.name);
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
  }: { readonly name?: string; readonly schemaVersion?: number } = {}
) => {
  const pending = opening.get(queryClient);

  if (pending !== undefined) {
    await pending;
  }

  if (copies.get(queryClient)?.owner === owner) {
    return;
  }

  const open = async () => {
    await eraseLocalCopy(queryClient);

    const database = await openDatabase(name, owner, schemaVersion);

    const coordinator =
      database === null
        ? undefined
        : new BrowserCollectionCoordinator({ dbName: name });

    copies.set(queryClient, {
      channel: openChannel(),
      coordinator,
      database,
      name,
      owner,
      persistence:
        database === null
          ? undefined
          : createBrowserWASQLitePersistence({ coordinator, database }),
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

/** Records a successful sync: the copy lives 7 days from the last one. */
export const markSynced = (queryClient: QueryClient) => {
  const copy = copies.get(queryClient);

  if (copy === undefined || copy.database === null) {
    return;
  }

  try {
    writeLabel(copy.name, {
      owner: copy.owner,
      schemaVersion: copy.schemaVersion,
      syncedAt: Date.now(),
    });
  } catch {
    // WARNING: the label keeps its last sync, so the copy only expires sooner.
  }
};

export const onEraseLocalCopy = (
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
  const channel = copies.get(queryClient)?.channel;

  channel?.addEventListener("message", listener);

  return () => {
    channel?.removeEventListener("message", listener);
  };
};
