# The browser keeps a copy of the User's data in TanStack DB

Status: accepted. Supersedes in part ADR 0009. Superseded in part by ADR 0020: the server renders no page; and by ADR 0021: there is no service worker.

Every change waited for the server before it showed, and the app showed nothing without a network. We want changes to show at once and the last data seen to stay readable offline. Writes made offline, sent when the network returns, come later; the choice below is made for them.

## Decision

- **One TanStack DB collection per entity** (Wishlists, Wishes, Reservations, Friends, Circles, Notifications), each a query collection fed by the existing API through TanStack Query. A page is a live query over them. The User's own data syncs in full; a Friend's Wishes load when their Wishlist opens.
- **Collections persist in SQLite in the browser** (`@tanstack/browser-db-sqlite-persistence`, on OPFS). Without OPFS, they stay in memory and the app is online-only.
- **Every change is optimistic** and rolls back with a message when the server refuses it, except a password, Sign-in, a Data export and picture uploads.
- **Reservations need a connection.** Two Friends reserving one Wish offline would learn only later that one of them lost; the server stays the judge.
- **The copy is erased** on Sign-out, when another User signs in, on the first 401 after reconnecting, after 7 days without a sync, and when its shape changes. A `BroadcastChannel` erases it in every open tab.
- **SSR reads only the current User and the Feature flags.** Pages backed by collections render in the browser from the local copy. This replaces "the server's queries go with the page" of ADR 0009 for those pages; its 30 second `staleTime` stays, and collections also read again on reconnect and on focus.
- **A service worker serves a generic shell offline** (TanStack Start's SPA shell), precaches assets and caches pictures on first view, under a size cap. It never caches a server-rendered page, since that HTML holds the User's data.
- **No Feature flag.** Collections replace queries module by module, one PR each.
- `@tanstack/db`, `@tanstack/react-db` and `@tanstack/browser-db-sqlite-persistence` are release candidates, pinned to an exact version.

## Considered Options

- TanStack Query with `persistQueryClient` and optimistic `onMutate`: less to change now, but a queue of offline writes would need a store of its own; `@tanstack/offline-transactions` adds that queue on top of collection mutations.
- A Release flag over persistence and the service worker: dropped to keep a single data path.
- Caching server-rendered pages in the service worker: they would outlive Sign-out with another User's Secret Wishes in them.

## Consequences

- The first visit to a page on a device shows its loading state; every later one shows the local copy at once, even offline.
- A visitor who is not signed in keeps nothing on the device.
- A Session that ends while the device is offline still shows the local copy until the device reaches the server again, within 7 days.
- A page that lists an entity across Wishlists may need a flat endpoint of its own.
