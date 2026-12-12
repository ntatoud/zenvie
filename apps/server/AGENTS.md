# apps/server

Effect 4 `HttpApi` app. It has no listener of its own: `apps/web` mounts its handler on `/api/$`.

## Modules

Every feature is a module in `src/modules/<name>/`, and its `index.ts` is its only interface: code outside the module imports `#/modules/<name>/index.ts`, never a file inside it (the `zenvie/module-boundaries` lint rule enforces it). The contract lives apart, in `packages/contracts`, since the web app imports it too; it imports only browser-safe code.

```
src/modules/<name>/
  index.ts           <Name>Module, the Layer of its endpoints
  lib/               hidden: only the module's own files import it
    service.ts         the service, a Context.Service holding the module's queries (no repository), its type inferred from its make
    handlers.ts        thin handlers that call the service
  index.test.ts      tests through the endpoints
```

To add one, copy `src/modules/wishlists`:

1. In `packages/contracts/src/<name>/`: the schemas and the `HttpApiGroup`, `.add`ed in `packages/contracts/src/api.ts`. An error an endpoint declares is a `Schema.TaggedStruct` with its status set on the endpoint (ADR 0002). Paths are relative; `/api` is the `Api` prefix. An endpoint only a signed-in User reaches adds `.middleware(Authenticated)` and declares exactly one Permission and its description with `.annotateMerge(documented("<resource>:<action>", description))` (ADR 0003; a test fails without it, `zenvie/prefer-shared-helpers` refuses a bare `.annotate(RequiredPermission, ...)`); its handler then gets `CurrentUser`. A new Permission goes in `packages/contracts/src/auth/permissions.ts`.
2. `lib/service.ts`: the service and its queries. Write `Context.Service<X>()(id, { make })` and type the parameters inline in `make`, never an interface beside it (`zenvie/inferred-services`). A `SqlError` is a defect (`Effect.orDie`) unless the contract declares an error for it; decode rows with `SqlSchema`. Keep the queries in the service while it only runs them. Once it holds logic of its own (a transaction, a rule checked before a write, a call to another module), move the queries to `lib/queries.ts`.
3. `lib/handlers.ts`: one handler per endpoint, calling the service. An endpoint of a feature behind a Feature flag declares `FeatureOff` with status 404 and its handler starts with `FeatureFlags.requireOn` (ADR 0008).
4. `index.ts`: export `<Name>Module`, the handlers with the service's Layer provided, and add it to `ApiRoutes` in `src/app.ts`.
5. `index.test.ts`: `const handler = testApp(database?, { emails, env, layers, memoMap, routes })` from `#/test/harness.ts`, with plain `Request`s. It builds the app lazily and disposes it after the file: `toWebHandler` alone builds its PGlite database as soon as the describe block is collected, so every block of a file boots at once and its first test can time out. Test the module at its endpoints, never its `lib/`. Emails are dropped unless a test passes `recordedEmails().layer` to read them. Use the module's helpers and add a new one there, never a copy in the test: `zenvie/prefer-shared-helpers` refuses `HttpRouter.toWebHandler` in a test and a local declaration under a helper's name.

## Database

- Build queries with `db` and run them with `executor` from `@zenvie/effect-kysely/kysely`, never Kysely's own `.execute()`: the executor joins the fiber's transaction and fails with a `SqlError`.
- New table: add `src/modules/database/lib/migrations/<NNNN>-<name>.ts`, register it by hand in `src/modules/database/lib/migrations.ts` (the server is bundled into the web app, so the folder is not read at runtime), then `vpr db:gen` and commit `db.gen.ts`. A worktree gets a database of its own, created and seeded by the first `vpr dev`, `db:migrate` or `db:seed`, which point its `.env` at it (`scripts/worktree-database.sh`); `db:gen` migrates a throwaway one. Pass that `.env`'s `DATABASE_URL` to anything else that reads the database: the one of `.env.example` is the main checkout's.
- A transaction locks rows in the one order of ADR 0022, table by table. A diff that takes a lock, or changes the order of two, adds a race test (`*.race.test.ts`, ADR 0013): PGlite runs one connection, so no other test sees a deadlock, and `vp test` skips race tests without `RACE_DATABASE_URL`. `vpr race` starts `compose.yaml`'s Postgres and runs them.
- Text a query matches (a search, accent folding, lowercasing) is normalised in SQL only, never also in TypeScript: the two disagree on some input (Unicode case, decomposed marks), and each disagreement is a bug (#386).
- The server never migrates: `vpr dev`, the production build and the Deploy Preview build do, before the server runs (ADR 0014). A migration ships before the code that needs it, so the code still live must keep working on the new schema. `vpr db:seed` (`src/seed.ts`) creates the dev Users, which the sign-in page offers in one click in development, and their data; Deploy Previews start from it too (ADR 0006).

## Conventions

- `src/env.ts` is the only place that reads an environment variable: a new one goes in `Env`, and code takes it from there, never `process.env` or its own `Config`.
- Import through the `#/` subpath import, with its `.ts` extension, or another package's exports.
- `effect/http` and `effect/http-api` are unstable in Effect 4; import from those subpaths, not `@effect/platform`.
- The `@effect/tsgo` lint rules only run through the patched toolchain the root `prepare` script installs, or `effect-tsgo vp check`.
