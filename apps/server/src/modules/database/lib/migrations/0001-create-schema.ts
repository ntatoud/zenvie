import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { sql } from "kysely";
import type { CreateTableBuilder } from "kysely";

import { executor, postgres } from "@zenvie/effect-kysely/kysely";

const { schema } = postgres();

type Table<C extends string> = CreateTableBuilder<string, C>;

/** A User id in yielded's tables: it references `users`. */
const subjectId = <C extends string>(table: Table<C>) =>
  table.addColumn("subject_id", "uuid", (column) =>
    column.notNull().references("users.id").onDelete("cascade")
  );

const text =
  <N extends string>(name: N) =>
  <C extends string>(table: Table<C>) =>
    table.addColumn(name, "text", (column) => column.notNull());

const integer =
  <N extends string>(name: N) =>
  <C extends string>(table: Table<C>) =>
    table.addColumn(name, "bigint", (column) => column.notNull());

const flag =
  <N extends string>(name: N) =>
  <C extends string>(table: Table<C>) =>
    table.addColumn(name, "boolean", (column) => column.notNull());

/**
 * `invite_token` stays in plain text: its User must see and copy it.
 * `picture_hash` turns into the Profile picture's URL on every read (ADR 0012).
 */
const createUsers = Effect.gen(function* createUsers() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("users")
      .addColumn("id", "uuid", (column) =>
        column.notNull().defaultTo(sql`uuidv7()`)
      )
      .addColumn("email", "text", (column) => column.notNull())
      .addColumn("display_name", "text", (column) => column.notNull())
      .addColumn("handle", "text", (column) => column.notNull())
      .addColumn("enabled", "boolean", (column) =>
        column.notNull().defaultTo(true)
      )
      .addColumn("auth_revision", "text", (column) => column.notNull())
      .addColumn("created_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("updated_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("role", "text", (column) => column.check(sql`role = 'admin'`))
      .addColumn("invite_token", "text", (column) =>
        column.unique().check(sql`invite_token ~ '^[A-Za-z0-9_-]{22}$'`)
      )
      .addColumn("picture_hash", "text")
      .addPrimaryKeyConstraint("users_pkey", ["id"])
      .addUniqueConstraint("users_email_key", ["email"])
      .addUniqueConstraint("users_handle_key", ["handle"])
      // `HANDLE_PATTERN` of the contract: stored lowercase, so the unique key
      // holds whatever the letter case.
      .addCheckConstraint(
        "users_handle_format",
        sql`handle ~ '^[a-z][a-z0-9_]{2,19}$'`
      )
  );
});

/**
 * yielded's tables under the prefix `auth_`, laid out as
 * `AuthPersistence.managed` names them (`modules/auth`): its columns, unique
 * keys and indexes. Its instants are epoch milliseconds, in `bigint`s.
 */
const createAuth = Effect.gen(function* createAuth() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("auth_identifiers")
      .$call(text("namespace"))
      .$call(text("value"))
      .addColumn("module_id", "text")
      .addColumn("credential_id", "text")
      .$call(subjectId)
      .$call(text("revision"))
      .addColumn("verified_at", "bigint")
      .$call(flag("active"))
      .addUniqueConstraint("auth_identifiers_namespace_value_key", [
        "namespace",
        "value",
      ])
  );
  yield* execute(
    schema
      .createIndex("auth_identifiers_subject_idx")
      .on("auth_identifiers")
      .columns(["subject_id", "namespace", "value"])
  );

  yield* execute(
    schema
      .createTable("auth_credentials")
      .$call(text("credential_id"))
      .$call(subjectId)
      .$call(text("revision"))
      .$call(flag("active"))
      .addUniqueConstraint("auth_credentials_credential_id_key", [
        "credential_id",
      ])
  );
  yield* execute(
    schema
      .createIndex("auth_credentials_subject_idx")
      .on("auth_credentials")
      .columns(["subject_id", "active", "credential_id"])
  );

  yield* execute(
    schema
      .createTable("auth_passwords")
      .$call(text("module_id"))
      .$call(subjectId)
      .$call(text("credential_id"))
      .$call(text("credential_revision"))
      .$call(text("verifier_version"))
      .$call(text("verifier"))
      .$call(text("normalization"))
      .addUniqueConstraint("auth_passwords_module_subject_key", [
        "module_id",
        "subject_id",
      ])
      .addUniqueConstraint("auth_passwords_module_credential_key", [
        "module_id",
        "credential_id",
      ])
  );

  yield* execute(
    schema
      .createTable("auth_sessions")
      .$call(text("session_id"))
      .$call(subjectId)
      .$call(text("digest"))
      .$call(text("security_revision"))
      .$call(integer("issued_at"))
      .$call(integer("expires_at"))
      .$call(integer("absolute_expires_at"))
      .$call(text("record"))
      .addUniqueConstraint("auth_sessions_session_id_key", ["session_id"])
      .addUniqueConstraint("auth_sessions_digest_key", ["digest"])
  );
  yield* execute(
    schema
      .createIndex("auth_sessions_subject_idx")
      .on("auth_sessions")
      .columns(["subject_id", "security_revision", "session_id"])
  );

  // A pending step of a sign-in; its subject is not always a User yet.
  yield* execute(
    schema
      .createTable("auth_pending")
      .$call(text("module_id"))
      .$call(text("kind"))
      .$call(text("digest"))
      .$call(text("version"))
      .$call(text("flow_id"))
      .$call(text("subject_id"))
      .$call(text("binding_digest"))
      .$call(text("snapshot"))
      .$call(integer("expires_at"))
      .$call(integer("attempt_limit"))
      .$call(integer("failed_attempts"))
      .$call(flag("consumed"))
      .addUniqueConstraint("auth_pending_digest_key", ["digest"])
  );
  yield* execute(
    schema
      .createIndex("auth_pending_expiry_idx")
      .on("auth_pending")
      .columns(["module_id", "expires_at", "digest"])
  );

  // Password reset proofs: created because yielded's registration needs a
  // reset configured, unused while no reset action is offered.
  yield* execute(
    schema
      .createTable("auth_proofs")
      .$call(text("module_id"))
      .$call(text("purpose"))
      .$call(text("series_key"))
      .$call(text("proof_id"))
      .$call(text("binding"))
      .$call(text("verifier_key_id"))
      .$call(text("verifier_digest"))
      .$call(integer("issued_at"))
      .$call(integer("expires_at"))
      .$call(integer("failed_attempts"))
      .addUniqueConstraint("auth_proofs_series_key", [
        "module_id",
        "purpose",
        "series_key",
      ])
      .addUniqueConstraint("auth_proofs_proof_id_key", [
        "module_id",
        "proof_id",
      ])
  );
});

/**
 * No unique key on `owner_id`: the create service holds the per-User limit.
 * Deleting is soft so a Reservation can leave its reserver a trace.
 * `event_date` is information only: nothing archives or hides by it.
 */
const createWishlists = Effect.gen(function* createWishlists() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("wishlists")
      .addColumn("id", "uuid", (column) =>
        column.notNull().defaultTo(sql`uuidv7()`)
      )
      .addColumn("owner_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addColumn("name", "text", (column) => column.notNull())
      .addColumn("currency", "text", (column) =>
        column.notNull().defaultTo("EUR")
      )
      .addColumn("deleted_at", "timestamptz")
      .addColumn("created_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("updated_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("event_date", "date")
      .addColumn("audience", "text", (column) =>
        column
          .notNull()
          .defaultTo("all-friends")
          .check(sql`audience IN ('all-friends', 'only-me', 'some')`)
      )
      .addPrimaryKeyConstraint("wishlists_pkey", ["id"])
  );

  yield* execute(
    schema
      .createIndex("wishlists_owner_idx")
      .on("wishlists")
      .columns(["owner_id"])
  );
});

/** `friendships` holds each pair of Friends once: the smaller User id first. */
const createFriendships = Effect.gen(function* createFriendships() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("friendships")
      .addColumn("first_user_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addColumn("second_user_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addColumn("created_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addPrimaryKeyConstraint("friendships_pkey", [
        "first_user_id",
        "second_user_id",
      ])
      .addCheckConstraint(
        "friendships_ordered_pair",
        sql`first_user_id < second_user_id`
      )
  );

  // The primary key serves lookups by the first id; this one, by the second.
  yield* execute(
    schema
      .createIndex("friendships_second_user_idx")
      .on("friendships")
      .columns(["second_user_id"])
  );
});

/**
 * `price` is in minor units. `content_updated_at` moves only on a visible edit,
 * to tell a reserver the Wish changed. A Secret Wish is a row with
 * `added_by_id` set; every Owner query leaves it out.
 */
const createWishes = Effect.gen(function* createWishes() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("wishes")
      .addColumn("id", "uuid", (column) =>
        column.notNull().defaultTo(sql`uuidv7()`)
      )
      .addColumn("wishlist_id", "uuid", (column) =>
        column.notNull().references("wishlists.id").onDelete("cascade")
      )
      .addColumn("title", "text", (column) => column.notNull())
      .addColumn("url", "text")
      .addColumn("image_url", "text")
      .addColumn("price", "integer")
      .addColumn("note", "text")
      .addColumn("archived_at", "timestamptz")
      .addColumn("archive_reason", "text")
      .addColumn("deleted_at", "timestamptz")
      .addColumn("content_updated_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("created_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("updated_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("added_by_id", "uuid", (column) =>
        column.references("users.id").onDelete("set null")
      )
      .addPrimaryKeyConstraint("wishes_pkey", ["id"])
  );

  yield* execute(
    schema
      .createIndex("wishes_wishlist_idx")
      .on("wishes")
      .columns(["wishlist_id"])
  );

  // A creator's Secret Wishes, for a Friendship's end and a User's delete.
  yield* execute(
    schema
      .createIndex("wishes_added_by_idx")
      .on("wishes")
      .columns(["added_by_id"])
      .where("added_by_id", "is not", null)
  );
});

/**
 * `reservations`, at most one per Wish: `wish_id` is the primary key, so of
 * two Users reserving one Wish at once the database lets one through. Deleting
 * a Wish is soft and keeps its Reservation, for the reserver to dismiss; a
 * hard delete of the row still takes it along.
 */
const createReservations = Effect.gen(function* createReservations() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("reservations")
      .addColumn("wish_id", "uuid", (column) =>
        column.notNull().references("wishes.id").onDelete("cascade")
      )
      .addColumn("user_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addColumn("comment", "text")
      .addColumn("created_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("updated_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addPrimaryKeyConstraint("reservations_pkey", ["wish_id"])
  );

  // The Wishes a User reserved, for the Reserved page.
  yield* execute(
    schema
      .createIndex("reservations_user_idx")
      .on("reservations")
      .columns(["user_id"])
  );
});

/**
 * `feature_flags`, one row per Feature flag an Admin has turned on or off. A
 * flag without a row is off; a row whose name no flag has any more is ignored
 * (ADR 0008).
 */
const createFeatureFlags = Effect.gen(function* createFeatureFlags() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("feature_flags")
      .addColumn("name", "text", (column) => column.primaryKey())
      .addColumn("enabled", "boolean", (column) => column.notNull())
      .addColumn("updated_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
  );
});

/**
 * `circles`, the named sets of Friends of an Owner, and `circle_members`, who
 * is in each. A unique key on the Owner and the lowercased name refuses a
 * name another of the Owner's Circles holds in any letter case, even when two
 * requests race. Deleting a Circle deletes its members' rows.
 */
const createCircles = Effect.gen(function* createCircles() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("circles")
      .addColumn("id", "uuid", (column) =>
        column.notNull().defaultTo(sql`uuidv7()`)
      )
      .addColumn("owner_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addColumn("name", "text", (column) => column.notNull())
      .addColumn("created_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addColumn("updated_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addPrimaryKeyConstraint("circles_pkey", ["id"])
  );

  // Also serves the lookups of an Owner's Circles.
  yield* execute(
    schema
      .createIndex("circles_owner_name_key")
      .unique()
      .on("circles")
      .columns(["owner_id", sql`lower(name)`])
  );

  yield* execute(
    schema
      .createTable("circle_members")
      .addColumn("circle_id", "uuid", (column) =>
        column.notNull().references("circles.id").onDelete("cascade")
      )
      .addColumn("friend_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addColumn("created_at", "timestamptz", (column) =>
        column.notNull().defaultTo(sql`now()`)
      )
      .addPrimaryKeyConstraint("circle_members_pkey", [
        "circle_id",
        "friend_id",
      ])
  );

  // The primary key serves lookups by Circle; this one, by Friend.
  yield* execute(
    schema
      .createIndex("circle_members_friend_idx")
      .on("circle_members")
      .columns(["friend_id"])
  );
});

/**
 * A trigger turns a `some` left empty into `only-me`, never wider, whatever
 * path deleted the row. Deferred to the commit, so replacing the rows in one
 * transaction sees no fallback (ADR 0010).
 */
const createAudience = Effect.gen(function* createAudience() {
  const execute = yield* executor;
  const client = yield* SqlClient.SqlClient;

  yield* execute(
    schema
      .createTable("wishlist_audience_circles")
      .addColumn("wishlist_id", "uuid", (column) =>
        column.notNull().references("wishlists.id").onDelete("cascade")
      )
      .addColumn("circle_id", "uuid", (column) =>
        column.notNull().references("circles.id").onDelete("cascade")
      )
      .addPrimaryKeyConstraint("wishlist_audience_circles_pkey", [
        "wishlist_id",
        "circle_id",
      ])
  );

  // The primary key serves lookups by Wishlist; this one, a Circle's delete.
  yield* execute(
    schema
      .createIndex("wishlist_audience_circles_circle_idx")
      .on("wishlist_audience_circles")
      .columns(["circle_id"])
  );

  yield* execute(
    schema
      .createTable("wishlist_audience_friends")
      .addColumn("wishlist_id", "uuid", (column) =>
        column.notNull().references("wishlists.id").onDelete("cascade")
      )
      .addColumn("friend_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addPrimaryKeyConstraint("wishlist_audience_friends_pkey", [
        "wishlist_id",
        "friend_id",
      ])
  );

  // The primary key serves lookups by Wishlist; this one, a Friendship ending.
  yield* execute(
    schema
      .createIndex("wishlist_audience_friends_friend_idx")
      .on("wishlist_audience_friends")
      .columns(["friend_id"])
  );

  yield* client.unsafe(`
    CREATE FUNCTION narrow_empty_audience() RETURNS trigger
    LANGUAGE plpgsql AS $$
    BEGIN
      UPDATE wishlists
        SET audience = 'only-me', updated_at = now()
        WHERE id = OLD.wishlist_id
          AND audience = 'some'
          AND NOT EXISTS (
            SELECT 1 FROM wishlist_audience_circles
            WHERE wishlist_id = OLD.wishlist_id
          )
          AND NOT EXISTS (
            SELECT 1 FROM wishlist_audience_friends
            WHERE wishlist_id = OLD.wishlist_id
          );
      RETURN NULL;
    END;
    $$
  `);

  for (const table of [
    "wishlist_audience_circles",
    "wishlist_audience_friends",
  ]) {
    yield* client.unsafe(`
      CREATE CONSTRAINT TRIGGER ${table}_narrow
        AFTER DELETE ON ${table}
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW EXECUTE FUNCTION narrow_empty_audience()
    `);
  }
});

/**
 * Soft-deletes a Secret Wish whose creator was deleted, so another Friend's
 * Reservation keeps its trace, and drops its note: the deleted User's own
 * words (ADR 0011).
 */
const createOrphanedSecretWishTrigger = Effect.gen(
  function* createOrphanedSecretWishTrigger() {
    const client = yield* SqlClient.SqlClient;

    // The same soft delete as a Wish's own (`wishlists/lib/wish-queries.ts`)
    // and a Friendship's end (`friends/lib/queries.ts`): a change to what
    // "deleted" sets changes all three.
    yield* client.unsafe(`
      CREATE FUNCTION delete_orphaned_secret_wish() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        NEW.note := NULL;
        NEW.updated_at := now();
        IF EXISTS (
          SELECT 1 FROM wishlists
          WHERE id = NEW.wishlist_id AND deleted_at IS NULL
        ) THEN
          NEW.deleted_at := coalesce(OLD.deleted_at, now());
        END IF;
        RETURN NEW;
      END;
      $$
    `);

    yield* client.unsafe(`
      CREATE TRIGGER wishes_delete_orphaned_secret
        BEFORE UPDATE OF added_by_id ON wishes
        FOR EACH ROW
        WHEN (OLD.added_by_id IS NOT NULL AND NEW.added_by_id IS NULL)
        EXECUTE FUNCTION delete_orphaned_secret_wish()
    `);
  }
);

/**
 * `user_pictures`, the bytes of a User's Profile picture, one row per User,
 * deleted with them. The bytes stay out of `users`, which every Session reads
 * (ADR 0012).
 */
const createUserPictures = Effect.gen(function* createUserPictures() {
  const execute = yield* executor;

  yield* execute(
    schema
      .createTable("user_pictures")
      .addColumn("user_id", "uuid", (column) =>
        column.notNull().references("users.id").onDelete("cascade")
      )
      .addColumn("bytes", "bytea", (column) => column.notNull())
      .addPrimaryKeyConstraint("user_pictures_pkey", ["user_id"])
  );
});

/** The whole schema, as it stood at the first public release. */
export const createSchema = Effect.gen(function* createSchema() {
  yield* createUsers;
  yield* createAuth;
  yield* createWishlists;
  yield* createFriendships;
  yield* createWishes;
  yield* createReservations;
  yield* createFeatureFlags;
  yield* createCircles;
  yield* createAudience;
  yield* createOrphanedSecretWishTrigger;
  yield* createUserPictures;
});
