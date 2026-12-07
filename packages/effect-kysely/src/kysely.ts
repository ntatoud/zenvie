import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import type { SqlError } from "effect/sql/SqlError";
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
} from "kysely";
import type {
  Compilable,
  DeleteResult,
  InsertResult,
  KyselyPlugin,
  MergeResult,
  UpdateResult,
} from "kysely";

// WARNING: Kysely's own execute would run nothing and return no rows, so refuse it: a query run without the executor must fail at once.
const compileOnlyDriver = () =>
  Object.assign(new DummyDriver(), {
    acquireConnection: (): never => {
      throw new Error(
        "This Kysely only builds queries: run them with the executor of @zenvie/effect-kysely/kysely."
      );
    },
  });

/**
 * A Kysely that only compiles queries. `executor` runs them on the `SqlClient`,
 * so a query joins the transaction of its fiber, fails with a `SqlError` and is
 * traced like any `sql` template.
 */
export const postgres = <Database>(
  options: { readonly plugins?: readonly KyselyPlugin[] } = {}
) =>
  new Kysely<Database>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: compileOnlyDriver,
      createIntrospector: (db) => new PostgresIntrospector(db),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
    plugins: [...(options.plugins ?? [])],
  });

/**
 * A row a query returns. A write without `returning` returns none: the
 * `SqlClient` gives no affected-row count.
 */
export type RowOf<Row> = [Row] extends [
  InsertResult | UpdateResult | DeleteResult | MergeResult,
]
  ? never
  : Row;

export type Execute = <Row>(
  query: Compilable<Row>
) => Effect.Effect<readonly RowOf<Row>[], SqlError>;

/**
 * The `execute` of the `SqlClient` in context. Read it once where a Layer is
 * built: a query still runs in the transaction of the fiber that runs it.
 */
export const executor: Effect.Effect<Execute, never, SqlClient.SqlClient> =
  SqlClient.SqlClient.pipe(
    Effect.map((sql) => <Row>(query: Compilable<Row>) => {
      const { sql: text, parameters } = query.compile();

      return sql.unsafe<RowOf<Row> & object>(text, parameters);
    })
  );
