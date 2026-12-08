# A Notification hides when its subject does, on read, not on every path that hides it

A Notification about a Wishlist or a Friend must never show that something exists once its User can no longer see it: an Audience narrowed, a Friendship ended, a Wishlist deleted. Listing Notifications filters out every one whose subject its User cannot see now, using the same visibility rule as the Wishlist pages. Before listing, the same request deletes that User's Notifications older than ninety days and those it filters out; no scheduled job sweeps them (the app's one, ADR 0017's weekly picture sweep, reads no Notification), and the rows of a User who never lists stay until that User is deleted.

## Considered Options

- Each path that hides a subject (a change of Audience, a Circle's delete, a Friendship's end, a User's delete, and later ones) deletes the Notifications it affects: every new path must remember it, and a cascade runs no module code. Same trap as ADR 0010.
- A database trigger, as in ADR 0010: visibility goes through Audience, Circles and Friendships, too much logic to repeat in SQL.

## Consequences

- The table holds rows no one sees until their User lists again, so the unread count must apply the same filter as the list, or it counts hidden ones.
- Notifications about a loss (a Reservation cancelled, a Wish or Wishlist deleted, a Friend who deleted themselves) point at the Reserved page, which stays visible, so the filter never hides them.
- Each list read pays for a visibility check on its subjects; the list is short (ninety days, merged unread ones), so it stays cheap.
