# The browser starts with the server's queries, and a tab reads its data ahead

Superseded in part by ADR 0019: a page backed by TanStack DB collections renders from the browser's copy. Superseded in part by ADR 0020: no page renders on the server, so no query goes with it.

Right after the app loaded, the first switch of tab hung for a moment. The root route's `beforeLoad` reads the current User and the Feature flags, which the server had read for the first page, but its query cache stayed on the server: the browser's started empty, so the first navigation waited for both reads again before it moved. Every page also read its data only once it rendered, and read it again each time it came back.

## Decision

- **The server's queries go with the page.** `setupRouterSsrQueryIntegration` (`@tanstack/react-router-ssr-query`, in `src/router.tsx`) sends every query the server read, finished or still under way, into the browser's cache. It also provides the `QueryClient` to React.
- **A tab reads its data ahead.** The route of each tab's page has a `loader` that starts its first query with `prefetchInBrowser` (`src/lib/prefetch-in-browser.ts`) and returns at once. With `defaultPreload: "intent"`, the router runs it when the tab is hovered or touched, so the read is under way before the tap. The loader never awaits: the page still renders its own loading state through `matchQuery`.
- **Queries stay fresh for 30 seconds** (`staleTime` of the `QueryClient`). A tab opened again within that time shows its data without reading it again; a mutation still invalidates what it changes.

## Considered Options

- Awaiting the query in the loader (`ensureQueryData`), with `useSuspenseQuery` in the page: the page would show its data on arrival, but a slow API would hold the tap back with nothing on screen, the delay this ADR removes.
- Prefetching on the server too: `api` calls `/api` by a relative URL, which only the browser resolves. The server would need the in-process client of `createServerFn` for each endpoint.
- Keeping `staleTime` at 0: every tab switch read its data again, and every prefetch on hover read it once more.

## Consequences

- The first page's HTML holds the current User and the Feature flags as the server read them; they are the User's own and no secret.
- A query that depends on another's result (the Wishes of a Wishlist) is not read ahead: its key is unknown until the first one answers.
- Data another User changed shows up to 30 seconds late on a page already read, unless the page reads it again (focus, retry, invalidation).
