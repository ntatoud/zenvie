# Zenvie

A pnpm monorepo on Vite+ (`vp`, see `CLAUDE.md`). `apps/web` is the TanStack Start UI and serves the API of `apps/server`, an Effect `HttpApi` app, under `/api`. Shared code lives in `packages/*`.

## Read first

Read the matching file before changing code in that area; the factory's Review enforces them.

| Area                                  | Read first                |
| ------------------------------------- | ------------------------- |
| UI, routes, forms in an app           | `apps/web/AGENTS.md`      |
| API, modules, database                | `apps/server/AGENTS.md`   |
| Components and the Tailwind theme     | `packages/ui/AGENTS.md`   |
| Form controls                         | `packages/form/AGENTS.md` |
| Decisions and their reasons           | `docs/adr/`               |
| Software factory (`factory:*` labels) | `factory/README.md`       |

`packages/ui`, `packages/form` and `packages/brand` come from ntatoud/quack-starter and keep its style (see the override in `oxlint.config.ts`).

## Verifying

`vp check`, `vpr fallow` and `vp test`. `pnpm exec ultracite fix` fixes lint and format; the Write/Edit hook already runs it.

`vpr fallow` fails on unused files, exports, types and dependencies, on any clone group and on a function over the complexity limits (`.fallowrc.jsonc`). Fix the finding: delete the dead code, or extract the shared code. Files no import reaches but a tool runs go in `supportEntry`. A suppression (`// fallow-ignore-next-line <kind> -- <reason>`) needs its reason, and fits only a clone whose shared form would lose its types.

`vpr tolerated` (in `static`) checks every suppression (`oxlint-disable`, `fallow-ignore`, `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error` outside tests) against `tolerated.ts`, per file and rule, and their total against its `LIMIT`. A new one goes in the list for review; a fix lowers the list and `LIMIT`. Never raise `LIMIT`: fix another suppression, or hand off for a human's sign-off.

## Code graph

`vpr callers` prints a PR's Callers section from the worktree's graphify code graph (`graphify-out/`, rebuilt by `.vite-hooks/graphify-refresh`). For the callers of one symbol, the `graphify` MCP server's `affected` answers with `path:line`.

## Documentation

An `AGENTS.md` holds what an agent would get wrong from reading the code alone: conventions, traps, and the reason behind a choice. Before adding a line, ask what an agent would break without it; if the code answers the question, leave the line out.

- Keep out anything that drifts with each feature: lists of modules, components, routes, endpoints, exports or fields, step-by-step accounts of how a feature works, and PR summaries. The code records them.
- A feature PR changes an `AGENTS.md` only when it adds or changes a convention. Rewrite the rule in place, and delete what it replaces; never append an account of the new feature.
- Point to an example in the code (`src/modules/wishlists`) instead of describing it.
- A reason that spans files goes in an ADR (`docs/adr/`); a local one in a short comment next to the code.
- Default to no comment. Write one only for a constraint, external quirk or invariant the code can't show, in 4 lines or fewer. Never a doc comment that names what the declaration below is ("The queries of the users table."), nor one on a re-export: `zenvie/no-low-value-comments` refuses a short comment with no reason in it (no "because", "never", "only", clause after a colon...).

## Taste

- When a hook dependency rule fires, first check whether the effect is needed, and whether adding the dependency changes when it runs.
- In JSX, work out a multi-way condition in a variable or helper above the `return`, not in a chain of ternaries.
- No barrel files inside an app; a package's entry point is fine.
- No new TODO or FIXME. For an existing one, do the task, delete it if it's done, or leave it; never reword it to get past the linter.
- If a rule here fights the task, say so and get a human's sign-off before breaking it.
- Never ship production: only the human runs "Deploy prod" (`scripts/deploy-prod.ts`). Test it in a throwaway repo with `netlify` stubbed, never against this one; `.claude/hooks/block-deploy-prod` refuses the attempt.
