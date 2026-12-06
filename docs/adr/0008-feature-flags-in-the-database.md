# Feature flags live in the database, and an Admin turns them on or off

A Feature flag turns a part of the app on or off for every User at once, without a deploy. The names are code (`FEATURE_FLAGS` in `packages/contracts/src/feature-flags/feature-flag.ts`), so every check of a flag is typed; the state is a row of `feature_flags`, which an Admin sets on Admin → Feature flags (`feature-flags:update`, ADR 0003). A flag without a row is off.

Each flag declares its kind next to its name (`FEATURE_FLAG_KINDS`), and the Admin page shows one section per kind:

- A Release flag covers a feature still being built or tried out. It is deleted, with every check of it, once the feature is released to everyone.
- An Operational flag is kept for good, and switched whenever the occasion calls for it: a Christmas theme, a maintenance banner, pausing Sign-up.

## Considered Options

- A hosted service (PostHog, LaunchDarkly, GrowthBook): targeting and rollouts by percentage, but a third party in every page load, its keys in every environment, and a second place to manage Admins. We need on and off for everyone; a service can replace the table once we need more.
- An environment variable per flag: Netlify applies a changed variable at the next deploy only.
- Flags kept in memory, or cached by the server: the app runs as Netlify functions, each with its own memory, so an Admin's change would reach some requests and not others until each instance expires.
- Dates on an Operational flag, so it turns itself on and off: left for when the first one exists. An Admin switches every flag by hand.
- 501 Not Implemented from an endpoint whose flag is off: that status says the server cannot handle the method at all, while the feature only does not exist for now.

## Consequences

- The server reads `feature_flags` on every call of `FeatureFlags` (`apps/server/src/modules/feature-flags`): one read by primary key, and no instance serves a stale state.
- While its flag is off, a feature does not exist: its page answers 404 and every link to it is hidden, and each of its endpoints declares `FeatureOff` with status 404 and starts with `FeatureFlags.requireOn`. Hiding the UI alone would let an unfinished feature write data no screen shows.
- `GET /api/feature-flags` needs no Session: a flag may hide a public page, and the states are no secret.
- The web app reads the flags in the root route's `beforeLoad` into the router context (`featureFlags`): every server render reads them fresh. A navigation never waits on them: it takes the cached flags and, once they are a minute old, reads them again in the background, so an Admin's change shows at a later navigation.
- A failed read keeps the flags the browser already holds. With none yet, every flag is off instead of failing the page: on the server when its read fails, and in the browser while it reads them (the server's read failed), so a waking database never holds a navigation back; they show from the navigation after the read lands. Then an Operational flag's look is lost for a while, and a Release feature hides, as it does in production by default. The server still answers its endpoints by the flags in the database.
- `pnpm db:seed` turns every Release flag on, and leaves a flag already set as it is: a local database and a Deploy Preview (emptied, then seeded, ADR 0006) exist to show unfinished work. Operational flags start off.
- No history: only the time of the last change is stored, not which Admin made it.
- Removing a flag removes its name and every check; its row stays and is ignored. Renaming one is removing it and adding another, off.
