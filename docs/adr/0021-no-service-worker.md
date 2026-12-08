# No service worker

Status: superseded by ADR 0023. Supersedes ADR 0019's "a service worker serves a generic shell offline".

The service worker showed a "Zenvie is waking up" page while a navigation was slow (a cold start), held the page in memory for its reload, reported how it ended to `/api/waking-reports`, showed an offline page, and cached the bundle's assets. With the database migrated at build time (ADR 0014) and pages rendered in the browser (ADR 0020), the cold start it covered is short, and the worker was a second app to keep right: its own cache rules, a page that had to reload at the right time, and an endpoint for its reports.

## Decision

- **No service worker**: `/sw.js`, `/waking`, `/offline` and `POST /api/waking-reports` are gone, and so is the in-app "waking up" hint of a slow load.
- **The root route unregisters a worker a device still has** and deletes its caches (`zenvie-assets-*`, `wishlist-offline-*`), as a browser keeps a registration whose script answers 404.
- The app stays installable through its manifest, which Chromium no longer ties to a service worker.

## Consequences

- Offline, a navigation shows the browser's own error page; a page already open still shows the TanStack DB copy (ADR 0019).
- A cold start shows the page's loading state for its whole length.
- Once no device runs the retired worker, its unregister script can go.
