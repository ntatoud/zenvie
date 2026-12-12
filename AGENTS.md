# Zenvie

A pnpm monorepo on Vite+. `apps/web` is the TanStack Start UI and serves the API of `apps/server`, an Effect `HttpApi` app, under `/api`. Shared code lives in `packages/*`.

## Vite+

Every tool runs through the `vp` CLI, the package manager included: `vp install` (after pulling too), `vp add`, `vp dlx` for a one-off binary. `vp help` lists the commands; `vpr <script>` is `vp run <script>`, and a `package.json` script whose name a `vp` command takes (`test`) runs only through `vpr`. Vitest, Oxlint, Oxfmt and tsdown come bundled: run them as `vp test`, `vp lint`, `vp fmt`, `vp pack`, and import `defineConfig` from `vite-plus` and test helpers from `vite-plus/test`.

## Read first

Read the matching file before changing code in that area; the factory's Review enforces them.

| Area                                  | Read first                           |
| ------------------------------------- | ------------------------------------ |
| UI, routes, forms in an app           | `apps/web/AGENTS.md`                 |
| API, modules, database                | `apps/server/AGENTS.md`              |
| Components and the Tailwind theme     | `packages/ui/AGENTS.md`              |
| Form controls                         | `packages/form/AGENTS.md`            |
| Writing or reviewing a test           | `.agents/skills/test-first/SKILL.md` |
| Decisions and their reasons           | `docs/adr/`                          |
| Software factory (`factory:*` labels) | `factory/README.md`                  |

A library's skill, linked into `.agents/skills` by `vp install` as `pnpm-workspace.yaml` allows, describes the library at its installed version; where it differs from an `AGENTS.md` or an ADR (rendering on the server, comments), the repo wins.

`packages/ui`, `packages/form` and `packages/brand` come from ntatoud/quack-starter and keep its style (see the override in `oxlint.config.ts`).

## Verifying

While you work, check what the change touches: `vp test <files>` and `vp check <paths>`. Before you push, `vpr ready` runs what CI runs: `static` (format, lint, `fallow`, `tolerated`, typecheck, build), then the tests of the packages changed since `origin/main`. A change is verified when it exits 0; a diff that touches SQL, a lock, a migration or a trigger also needs `vpr race`, which `ready` skips. The Write/Edit hook fixes lint and format in the file you edit; to fix other files, pass their paths to `vpr fix`, never the whole repo.

`vpr fallow` fails on unused files, exports, types and dependencies, on any clone group and on a function over the complexity limits (`.fallowrc.jsonc`). Fix the finding: delete the dead code, or extract the shared code. Files no import reaches but a tool runs go in `supportEntry`. A suppression (`// fallow-ignore-next-line <kind> -- <reason>`) needs its reason, and fits only a clone whose shared form would lose its types.

`vpr tolerated` (in `static`) checks every suppression (`oxlint-disable`, `fallow-ignore`, `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error` outside tests) against `tolerated.ts`, per file and rule, and their total against its `LIMIT`. A new one goes in the list for review; a fix lowers the list and `LIMIT`. Never raise `LIMIT`: fix another suppression, or hand off for a human's sign-off.

## Hit every surface

The defect to look for is the change that works on the path you tried and is missing on the others. Before calling a change done, check which of these it reaches:

- **Languages**: every word in English and French (`packages/i18n/messages/*.json`).
- **Offline**: a control that writes and a load that fails, as `apps/web/AGENTS.md` says.
- **Widths**: a phone, with its safe areas, and a desktop.
- **Permissions**: the endpoint's Permission, the page's guard, and the UI it shows or hides.
- **Contract**: a wire change goes in `packages/contracts`, so the server and the web app move together.
- **Reverse states**: every way in has a way out and shows it (add a Friend, remove them).

## Code graph

`vpr callers` prints a PR's Callers section from the worktree's graphify code graph (`graphify-out/`, rebuilt by `.vite-hooks/graphify-refresh`). For the callers of one symbol, the `graphify` MCP server's `affected` answers with `path:line`.

## Documentation

An `AGENTS.md` holds what an agent would get wrong from reading the code alone: conventions, traps, and the reason behind a choice. Before adding a line, ask what an agent would break without it; if the code answers the question, leave the line out. Every run reads this text, so it has a budget: `agent-context.json` counts its bytes by when they load: every turn (root docs, the description of each skill a model may invoke), with an area, or on demand (skills, `factory/`); `vpr agent-context --write` after an edit, and CI fails a pull request that grows a count unless a human adds the `agent-context-increase` label.

- Keep out anything that drifts with each feature: lists of modules, components, routes, endpoints, exports or fields, step-by-step accounts of how a feature works, and PR summaries. The code records them.
- A feature PR changes an `AGENTS.md` only when it adds or changes a convention. Rewrite the rule in place, and delete what it replaces; never append an account of the new feature.
- Point to an example in the code (`src/modules/wishlists`) instead of describing it.
- A reason that spans files goes in an ADR (`docs/adr/`); a local one in the PR, or in the code itself: a name, a constant, a small helper.
- No prose comments: `landmines/no-comments` allows only functional directives (`oxlint-disable-next-line <rule> -- <reason>`, `@ts-expect-error`), TSDoc on an exported symbol that says more than its name, and one line `// WARNING: ...` for a footgun that breaks silently (`// SAFETY: ...` on a type assertion).

## Taste

- When a hook dependency rule fires, first check whether the effect is needed, and whether adding the dependency changes when it runs.
- In JSX, work out a multi-way condition in a variable or helper above the `return`, not in a chain of ternaries.
- No barrel files inside an app; a package's entry point is fine.
- No new TODO or FIXME. For an existing one, do the task, delete it if it's done, or leave it; never reword it to get past the linter.
- If a rule here fights the task, say so and get a human's sign-off before breaking it.
- Never ship production: only the human runs "Deploy prod" (`scripts/deploy-prod.ts`). Test it in a throwaway repo with `netlify` stubbed, never against this one; `.claude/hooks/block-deploy-prod` refuses the attempt.
