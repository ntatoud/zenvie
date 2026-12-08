# A service worker starts the app offline

Status: accepted. Supersedes ADR 0021.

Without a service worker, the device's copy (ADR 0019) only helped a tab left open: offline, a reload, a new tab or the installed app showed the browser's error page, and a route whose code the tab never loaded failed. The worker ADR 0021 removed did much more (a "waking up" page, held pages, reports); this one does only what starting offline needs.

## Decision

- **The build writes `/sw.js`** (`src/modules/pwa/service-worker-plugin.ts`) from `sw.js` and the client bundle: it precaches every file under `/assets/` and the document shell of `/`, in a cache named for the build. A deploy installs a new worker, which takes over once every tab of the last one is closed, and drops the last cache.
- **Offline, any navigation gets that shell.** The server renders no page (ADR 0020), so the shell of `/` is the shell of every path and holds no User's data. Online, a navigation goes to the network and is never cached.
- **Pictures seen are kept, 100 at most**: images from another origin (R2, ADR 0018) or under `/pictures/`. The network answers first and the kept copy only when it fails, since R2's answers to an `<img>` are opaque and may hide an error: a broken answer is replaced by the next good one. They are kept only in the Cache Storage `zenvie-pictures` the page opened with a User's copy, marked by its entry `/zenvie-pictures-opened`, and deleted when the copy is erased, so a visitor keeps none. The worker's own `caches.open` would recreate a deleted cache, so it saves nothing in one without that mark and deletes it.
- **The current User starts from the copy.** The copy's label keeps the signed-in User; a load that cannot reach the server starts as them while the copy would open (same schema version, synced within 7 days). The Feature flags start off.
- **Only a production build registers it.**

## Consequences

- A new deploy reaches a device after its tabs close, not on the next load.
- Offline, every Feature flag reads off until the server answers.
- A Session that ended while the device was offline shows the copy until the first 401, as ADR 0019 already says.
