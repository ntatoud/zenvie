# Race tests run on a real Postgres, ordered by a row another connection holds

PGlite runs one connection, so two transactions never race in a test. #193 failed three Reviews on races, one new bug each round (a lock-order deadlock in `setAudience` among them), and no test could have caught one (issue #225).

A race test (`*.race.test.ts`, `apps/server/src/modules/wishlists/audience.race.test.ts`) gets a database of its own on the Postgres server at `RACE_DATABASE_URL`, migrated and dropped after the file (`makeRaceDatabase`, `apps/server/src/test/postgres.ts`). It sends two requests to the endpoints, as the other tests do, and orders them with a third connection: `holdRow` locks a row both need, `untilWaiting(n)` waits until `n` sessions wait on a lock (`pg_stat_activity`), then the row is released. A deadlock (`40P01`) is a `SqlError`, so a defect and a 500, which the test's statuses show.

Without `RACE_DATABASE_URL` a race test is skipped. Locally it is the Postgres of `compose.yaml` (`vpr services:up`); CI runs the race tests in a job of their own, `Race tests`, with a Postgres service.

## Considered Options

- A Neon branch per run (ADR 0007): a network round trip per query, an API key in CI, and no run offline, for a database the test drops a minute later.
- Testing at the service layer: the two transactions would skip the handlers' own reads, and every other server test is at the endpoints.
- Firing the two requests many times at once and hoping they interleave: a deadlock's window is milliseconds, so such a test passes most runs whether the bug is there or not.
- A barrier inside the transactions (`pg_advisory_lock` in a test-only trigger, or wrapping the client's queries): it works, but adds test-only code to the database or the client. A held row needs neither.

## Consequences

- With #193's R2-BUG-1 fix reverted, the test fails every run with `deadlock detected`; with it, it passes, in about 1.2s.
- `holdRow` stops a transaction just before a lock it needs, never just after one it took. A race test encodes one interleaving its author picks: it checks a lock order (ADR 0010), it does not search for races. A bug that needs another interleaving needs another row held, and another test.
- Race tests run on every pull request, beside the other jobs, so they add a runner but no wall time.
- Review asks for a race test when a diff takes a lock or changes the order of two (`apps/server/AGENTS.md`).
