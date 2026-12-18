import { Effect, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import { sql } from "kysely";

import { ExportedContribution } from "@zenvie/contracts/auth/data-export";
import { MyContribution } from "@zenvie/contracts/wishlists/contribution";
import { executor } from "@zenvie/effect-kysely/kysely";

import { db } from "#/modules/database/index.ts";
import { deleteOwn } from "#/modules/reservations/lib/fragments.ts";

const ByUser = Schema.Struct({ userId: Schema.String, wishId: Schema.String });

const Written = Schema.Struct({
  ...ByUser.fields,
  amount: Schema.NullOr(Schema.Int),
  comment: Schema.NullOr(Schema.String),
});

const Sharing = Schema.Struct({
  ...ByUser.fields,
  openToSharing: Schema.Boolean,
});

const Pricing = Schema.Struct({
  ...ByUser.fields,
  purchasePrice: Schema.NullOr(Schema.Int),
});

export const ContributionRow = Schema.Struct({
  amount: Schema.NullOr(Schema.Int),
  comment: Schema.NullOr(Schema.String),
  contributorDisplayName: Schema.String,
  contributorId: Schema.String,
  wishId: Schema.String,
});

const ContributedWish = Schema.Struct({
  contributorName: Schema.String,
  ownerName: Schema.String,
  reserverId: Schema.String,
  wishTitle: Schema.String,
});

const myContribution = ["wishId", "amount", "comment"] as const;

const makeContributionReadQueries = Effect.gen(
  function* makeContributionReadQueries() {
    const execute = yield* executor;

    const contributionsTo = SqlSchema.findAll({
      Request: Schema.Array(Schema.String),
      Result: ContributionRow,
      execute: (wishIds) =>
        execute(
          db
            .selectFrom("contributions")
            .innerJoin("users", "users.id", "contributions.userId")
            .select([
              "contributions.amount",
              "contributions.comment",
              "users.displayName as contributorDisplayName",
              "users.id as contributorId",
              "contributions.wishId",
            ])
            .where("contributions.wishId", "in", wishIds)
            .orderBy("contributions.createdAt")
            .orderBy("contributions.userId")
        ),
    });

    // WARNING: `for no key update` keeps the Reservation, its sharing and Purchase price until the Contribution commits: a cancel, a close or another Contribution waits for it, so two never pass the Purchase price together.
    const heldReservation = SqlSchema.findOneOption({
      Request: Schema.String,
      Result: Schema.Struct({
        openToSharing: Schema.Boolean,
        purchasePrice: Schema.NullOr(Schema.Int),
        reserverId: Schema.String,
      }),
      execute: (wishId) =>
        execute(
          db
            .selectFrom("reservations")
            .select(["openToSharing", "purchasePrice", "userId as reserverId"])
            .where("wishId", "=", wishId)
            .forNoKeyUpdate()
        ),
    });

    const givenBesides = SqlSchema.findOne({
      Request: ByUser,
      Result: Schema.Struct({ given: Schema.Finite }),
      execute: ({ userId, wishId }) =>
        execute(
          db
            .selectFrom("contributions")
            .select(sql<number>`coalesce(sum(amount), 0)::float8`.as("given"))
            .where("wishId", "=", wishId)
            .where("userId", "!=", userId)
        ),
    });

    const contributionOf = SqlSchema.findOneOption({
      Request: ByUser,
      Result: Schema.Struct({
        amount: Schema.NullOr(Schema.Int),
        reserverId: Schema.String,
      }),
      execute: ({ userId, wishId }) =>
        execute(
          db
            .selectFrom("contributions")
            .innerJoin(
              "reservations",
              "reservations.wishId",
              "contributions.wishId"
            )
            .select([
              "contributions.amount",
              "reservations.userId as reserverId",
            ])
            .where("contributions.wishId", "=", wishId)
            .where("contributions.userId", "=", userId)
        ),
    });

    const contributedWish = SqlSchema.findOne({
      Request: ByUser,
      Result: ContributedWish,
      execute: ({ userId, wishId }) =>
        execute(
          db
            .selectFrom("reservations")
            .innerJoin("wishes", "wishes.id", "reservations.wishId")
            .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
            .innerJoin("users as owners", "owners.id", "wishlists.ownerId")
            .innerJoin("users as contributors", (join) =>
              join.on("contributors.id", "=", userId)
            )
            .select([
              "contributors.displayName as contributorName",
              "owners.displayName as ownerName",
              "reservations.userId as reserverId",
              "wishes.title as wishTitle",
            ])
            .where("reservations.wishId", "=", wishId)
        ),
    });

    const exportedBy = SqlSchema.findAll({
      Request: Schema.String,
      Result: ExportedContribution,
      execute: (userId) =>
        execute(
          db
            .selectFrom("contributions")
            .innerJoin(
              "reservations",
              "reservations.wishId",
              "contributions.wishId"
            )
            .innerJoin("wishes", "wishes.id", "contributions.wishId")
            .innerJoin("wishlists", "wishlists.id", "wishes.wishlistId")
            .innerJoin("users as owners", "owners.id", "wishlists.ownerId")
            .innerJoin(
              "users as reservers",
              "reservers.id",
              "reservations.userId"
            )
            .select((eb) => [
              "contributions.amount",
              eb("wishes.archivedAt", "is not", null).as("archived"),
              "contributions.comment",
              "contributions.createdAt as contributedAt",
              "wishlists.currency",
              eb
                .or([
                  eb("wishes.deletedAt", "is not", null),
                  eb("wishlists.deletedAt", "is not", null),
                ])
                .as("deleted"),
              "owners.handle as ownerHandle",
              "reservers.handle as reserverHandle",
              "wishes.title as wishTitle",
            ])
            .where("contributions.userId", "=", userId)
            .orderBy("contributions.createdAt")
            .orderBy("contributions.wishId")
        ),
    });

    return {
      contributedWish: (byUser: typeof ByUser.Type) =>
        contributedWish(byUser).pipe(Effect.orDie),
      contributionOf: (byUser: typeof ByUser.Type) =>
        contributionOf(byUser).pipe(Effect.orDie),
      contributionsTo: (wishIds: readonly string[]) =>
        wishIds.length === 0
          ? Effect.succeed([])
          : contributionsTo(wishIds).pipe(Effect.orDie),
      exportedBy: (userId: string) => exportedBy(userId).pipe(Effect.orDie),
      givenBesides: (byUser: typeof ByUser.Type) =>
        givenBesides(byUser).pipe(
          Effect.map(({ given }) => given),
          Effect.orDie
        ),
      heldReservation: (wishId: string) =>
        heldReservation(wishId).pipe(Effect.orDie),
    };
  }
);

const makeContributionWriteQueries = Effect.gen(
  function* makeContributionWriteQueries() {
    const execute = yield* executor;

    const insert = SqlSchema.findOneOption({
      Request: Written,
      Result: MyContribution,
      execute: (values) =>
        execute(
          db
            .insertInto("contributions")
            .values(values)
            .onConflict((conflict) =>
              conflict.columns(["wishId", "userId"]).doNothing()
            )
            .returning(myContribution)
        ),
    });

    const update = SqlSchema.findOneOption({
      Request: Written,
      Result: MyContribution,
      execute: ({ amount, comment, userId, wishId }) =>
        execute(
          db
            .updateTable("contributions")
            .set({ amount, comment, updatedAt: new Date() })
            .where("wishId", "=", wishId)
            .where("userId", "=", userId)
            .returning(myContribution)
        ),
    });

    const remove = SqlSchema.findOneOption({
      Request: ByUser,
      Result: Schema.Struct({ wishId: Schema.String }),
      execute: (byUser) => execute(deleteOwn("contributions", byUser)),
    });

    const setSharing = SqlSchema.findOneOption({
      Request: Sharing,
      Result: Schema.Struct({ openToSharing: Schema.Boolean }),
      execute: ({ openToSharing, userId, wishId }) =>
        execute(
          db
            .updateTable("reservations")
            .set({ openToSharing, updatedAt: new Date() })
            .where("wishId", "=", wishId)
            .where("userId", "=", userId)
            .returning("openToSharing")
        ),
    });

    const setPurchasePrice = SqlSchema.findOneOption({
      Request: Pricing,
      Result: Schema.Struct({ purchasePrice: Schema.NullOr(Schema.Int) }),
      execute: ({ purchasePrice, userId, wishId }) =>
        execute(
          db
            .updateTable("reservations")
            .set({ purchasePrice, updatedAt: new Date() })
            .where("wishId", "=", wishId)
            .where("userId", "=", userId)
            .returning("purchasePrice")
        ),
    });

    return {
      insert: (values: typeof Written.Type) =>
        insert(values).pipe(Effect.orDie),
      remove: (byUser: typeof ByUser.Type) => remove(byUser).pipe(Effect.orDie),
      setPurchasePrice: (pricing: typeof Pricing.Type) =>
        setPurchasePrice(pricing).pipe(Effect.orDie),
      setSharing: (sharing: typeof Sharing.Type) =>
        setSharing(sharing).pipe(Effect.orDie),
      update: (values: typeof Written.Type) =>
        update(values).pipe(Effect.orDie),
    };
  }
);

/**
 * The queries of Contributions, and of the sharing and Purchase price of a
 * Reservation. A
 * SqlError, or a row that does not decode, is a defect.
 */
export const makeContributionQueries = Effect.gen(
  function* makeContributionQueries() {
    return {
      ...(yield* makeContributionReadQueries),
      ...(yield* makeContributionWriteQueries),
    };
  }
);
