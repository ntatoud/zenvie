---
name: implement-issue
description: Build one issue of this repo test-first, in a software factory run. Implement runs follow it.
disable-model-invocation: true
---

Build the issue that [`factory/tasks/implement.md`](../../../factory/tasks/implement.md) hands you, test-first as [test-first](../test-first/SKILL.md) says. How you get there is yours to choose; what follows is what done means, and the traps earlier runs fell into.

## Done when

- Every behaviour the issue's "Done when" asks for has proof, as [test-first](../test-first/SKILL.md) says: a kept test at a seam when it clears the keep bar, otherwise a line for the PR's Evidence that says how you checked it.
- The seams are written down, each with what it catches and what it misses: the PR's Summary carries the list, so the Review and the human can judge where the tests sit.
- Every caller of an existing symbol you changed still works. graphify `affected` lists them before you change it; `vpr callers` prints the PR's Callers section once the diff is written ([open-pr](../open-pr/SKILL.md)).
- The commits are small and conventional, each ending in `(#<n>)`: a Review round reads them one by one.
- Each pair `vp run fallow similar-code --changed-since origin/main -q` reports is merged, or the Summary says why the two differ.

## Traps

- `gh issue view <n> --comments` prints nothing here; read comments with `--json title,body,labels,comments`. The issue's linked decisions and parent issue often carry half the spec.
- Duplication is the finding Reviews raise most. Before writing a schema, mapper, filter or query, look for one that exists (graphify `query_graph`, or `grep` its fields).
- When fallow answers that its model is not set up, say so in the PR's Evidence and go on: its `setup` downloads a model, which a run has no business doing.
- Change an `AGENTS.md` only when the issue added or changed a convention, as the Documentation section of the root `AGENTS.md` says. A new feature alone is no reason, and the Review fails a line that describes one.
