# The browser keeps a copy of the User's data in TanStack DB

Status: accepted. Supersedes in part ADR 0009. Superseded in part by ADR 0020: the server renders no page; and by ADR 0023: the service worker serves the shell of `/` and starts as the User the copy keeps.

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

## Traps

Each one failed a Review of a collection PR (#408, #417, #419, #420). A new collection checks every one with a test.

- **A read lands after the confirmation.** A list read started before the save, and answered after it, turns the row back, or has already dropped it so the confirming write throws. Confirm with `writeUpsert`, or `unlessGone` around `writeUpdate` and `writeDelete` (`src/lib/optimistic-change.ts`), and cancel the list query before the save or invalidate it once after, so no older read lands last.
- **A new row carries a temporary id until the server answers.** An edit, an archive or a delete sent in that window names an id the server never saw, and an open detail closes when the saved row replaces it. Disable changes to a row until its add settles, and move an open detail from the temporary id to the saved one.
- **A new row shows twice.** The confirming write puts the saved row in while the temporary one still shows. Make it the last step of the save, and read counts again only once the transaction settles.
- **The last User's copy outlives them.** A collection made outside `collectionPerClient` (`src/lib/local-database.ts`) is not erased on a switch of User. Another tab erases a copy only when it belongs to the User whose Session ended, and every erase is broadcast, a sign-in with no copy open included.
- **A field the server derives never refreshes.** The collection's one observer stays subscribed across pages, so a list no longer reads again on mount. A change that moves a derived field (a Wishlist's Wish count) invalidates the list it comes from.

## Considered Options

- TanStack Query with `persistQueryClient` and optimistic `onMutate`: less to change now, but a queue of offline writes would need a store of its own; `@tanstack/offline-transactions` adds that queue on top of collection mutations.
- A Release flag over persistence and the service worker: dropped to keep a single data path.
- Caching server-rendered pages in the service worker: they would outlive Sign-out with another User's Secret Wishes in them.

## Consequences

- The first visit to a page on a device shows its loading state; every later one shows the local copy at once, even offline.
- A visitor who is not signed in keeps nothing on the device.
- A Session that ends while the device is offline still shows the local copy until the device reaches the server again, within 7 days.
- A page that lists an entity across Wishlists may need a flat endpoint of its own.
