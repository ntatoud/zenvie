---
name: test-first
description: When a test is worth keeping, where it goes, and the red to green loop. Read before writing or reviewing a test; implement-issue follows it.
disable-model-invocation: true
---

# Test-Driven Development

TDD is the red → green loop. This skill is the reference that makes that loop produce tests worth keeping: proof against kept tests, what a good test is, where tests go, the anti-patterns, and the rules of the loop.

## Proof and the keep bar

Every behaviour you change needs **proof**: a test seen red then green, a repro command, or a capture. Proof is not a kept test. Commit a new test, or a new row of a table, only when both hold:

1. It catches a regression that types, schemas, lint and the tests already there miss.
2. A User would hit it on an ordinary path, or it guards a sensitive area: Permissions, one User's data kept from another, tokens and secrets, data loss, a migration, the lock order of ADR 0022, the offline copy.

Leave out what a type or schema guarantees, wiring, a mirror of a mock's calls, and copy, layout or ordering tweaks: a capture proves those. Extend a test or table that already covers the behaviour before adding an `it`, and test at one seam, the lowest that fails on `main`. A narrow fix with no new test is a normal outcome; its proof goes in the PR's Evidence.

When exploring the codebase, name tests and interfaces in the project's domain language, as the `AGENTS.md` files and the issue use it.

## What a good test is

Tests verify behavior through public interfaces, not implementation details. Code can change entirely; tests shouldn't. A good test reads like a specification: "user can checkout with valid cart" tells you exactly what capability exists, and it survives refactors because it doesn't care about internal structure.

See [tests.md](tests.md) for examples and [mocking.md](mocking.md) for mocking guidelines.

## Seams: where tests go

A **seam** is the public boundary you test at: the interface where you observe behavior without reaching inside. Tests live at seams, never against internals.

**Test only at seams you wrote down first.** Choose the seams yourself before the first test, and write each down with a one-line note on what it catches and what it misses. The PR's Summary carries that list, where the Review run and the human judge it. You can't test everything: choosing the seams up front is how testing effort lands on the critical paths and complex logic instead of every edge case.

The repo already names its seams: a server module is tested through its endpoints, with `testApp` of `#/test/harness.ts` and plain `Request`s (`apps/server/AGENTS.md`), never its `lib/`; a package through its entry point (`packages/*/src/*.test.ts`).

## Anti-patterns

- **Implementation-coupled**: mocks internal collaborators, tests private methods, or verifies through a side channel (querying the database instead of using the interface). The tell: the test breaks when you refactor but behavior hasn't changed.
- **Tautological**: the assertion recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`, a snapshot derived by hand the same way, a constant asserted equal to itself), so it passes by construction and can never disagree with the code. Expected values must come from an independent source of truth: a known-good literal, a worked example, the spec.
- **Horizontal slicing**: writing all tests first, then all implementation. Bulk tests verify _imagined_ behavior: you test the _shape_ of things rather than user-facing behavior, the tests go insensitive to real changes, and you commit to test structure before understanding the implementation. Work in **vertical slices** instead: one test → one implementation → repeat, each test a **tracer bullet** that responds to what the last cycle taught you.

## Rules of the loop

- **Red before green.** Write the failing test first, then only enough code to pass it: a test never seen failing may pass by construction. Don't anticipate future tests or add speculative features.
- **One slice at a time.** One seam, one test, one minimal implementation per cycle.
- **Refactoring is not part of the loop.** Refactor once the slices are green; the Review run then judges the structure.
