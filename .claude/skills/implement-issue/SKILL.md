---
name: implement-issue
description: Build one issue of this repo test-first, in a software factory run. Implement runs follow it.
disable-model-invocation: true
---

Build the issue that [`factory/tasks/implement.md`](../../../factory/tasks/implement.md) hands you, in slices, each one green before the next.

1. **Read.** The issue with its comments (`gh issue view <n> --repo ntatoud/zenvie --json title,body,labels,comments`; `--comments` prints nothing here), the decisions and the parent issue it links, `AGENTS.md`, `CLAUDE.md`, and the `AGENTS.md` of every app or package you will change. For each existing symbol you will change, list its callers with graphify `affected`; once the diff is written, `vpr callers` prints the PR's Callers section ([open-pr](../open-pr/SKILL.md)). Done when you can list every behaviour the issue's "Done when" asks for, and every caller your change must keep working.
2. **Choose the seams.** The public interfaces your tests go through, each with a one-line note on what it catches and what it misses. Done when the list is written down: the PR's Summary will carry it.
3. **Build.** Follow [test-first](../test-first/SKILL.md): one red test at a seam, the least code that turns it green, then the next slice. After each slice, run the typecheck and that slice's test file (`vp test run <file>` from its package), and commit it with a conventional message ending in `(#<n>)`.
4. **Refactor** once every slice is green, the tests still green after it. Duplication is the finding Reviews raise most: for each schema, mapper, filter or query you wrote, search for one that exists (graphify `query_graph`, or `grep` its fields) and reuse it. Then run `vp run fallow similar-code --changed-since origin/main -q` and merge each pair it reports, or say in the PR's Summary why the two differ. When it answers that the model is not set up, write that in the PR's Evidence and go on: never run its `setup`. Done when every reported pair is merged or explained.
5. **Docs.** Change an `AGENTS.md` only if the issue added or changed a convention, as the Documentation section of the root `AGENTS.md` says; a new feature alone is no reason. Done when every line you add there states a rule, a trap, or a reason, not what the feature does.

Done when every behaviour listed in step 1 has a green test, or, where no test fits, a line for the PR's Evidence that says how you checked it.
