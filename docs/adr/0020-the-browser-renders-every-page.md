# The browser renders every page

Status: accepted. Supersedes ADR 0009's "the server's queries go with the page" and ADR 0019's "SSR reads only the current User and the Feature flags".

Since ADR 0019, pages render from the browser's copy of the User's data, so the server rendered little more than the current User and the Feature flags. Keeping that render cost a second data path: server functions that call the API in process, the query cache sent with the page, a 403 set on the response, and code that ran on both sides and had to agree for hydration.

## Decision

- **No route renders on the server.** `src/start.ts` sets `defaultSsr: false`. The server answers every page with the document shell: `<html lang>`, the root route's `head` (title, description, Open Graph tags, manifest, icons) and the Preferences script, without running a `beforeLoad`, a `loader` or a component.
- **The browser reads the current User and the Feature flags** in the root route's `beforeLoad`. The first load waits for both; afterwards the Feature flags are read cached first, again in the background once stale (`readCachedFirst`).
- **The router provides the `QueryClient` to React** through its `Wrap` option; `@tanstack/react-router-ssr-query` is gone.
- Server routes (`/api`, the manifest, the Open Graph images) and server functions stay on the server.

## Considered Options

- TanStack Start's SPA mode (`spa.enabled`): it prerenders one shell at build time. That render runs the root route's `beforeLoad`, so the build would need the database, and the shell's Language and Open Graph tags would be fixed at build time instead of per request. On Netlify every page still goes through the server function, so the shell gains nothing there.

## Consequences

- A page shows its pending state until the current User arrives, on every first load.
- A page's own `head` (an Invite's "… invites you" title) applies in the browser only: a link preview shows the app's generic Open Graph tags.
- A Forbidden Admin page answers 200; the page still shows Forbidden, and the API still refuses (ADR 0003).
