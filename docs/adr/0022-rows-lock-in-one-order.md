# Every transaction locks rows in one order

Status: accepted. Extends ADR 0010's lock order to every table.

ADR 0010 ordered the locks of an Audience change only. #409 failed five Reviews on deadlocks, one new pair of paths each round: a User's delete, a Friendship's end, a Wishlist's delete and a change of Audience each locked Wishlists, Wishes and Audience rows in an order of their own.

## Decision

A transaction takes its row locks (`for update`, `for share`, an `update` or `delete`, a trigger's, a cascade's) table by table in this order, and skips the tables it does not need:

1. `users`, for a per-User limit (`lockUser`, `apps/server/src/modules/database/lib/lock-user.ts`);
2. `friendships`;
3. `circles`;
4. `circle_members`;
5. `wishlist_audience_circles`, then `wishlist_audience_friends`;
6. `wishlists`;
7. `wishes`;
8. `reservations`;
9. `contributions`;
10. `notifications`.

- Within a table, rows go in key order: Friendships by `(firstUserId, secondUserId)`, Audience rows by `(wishlistId, circleId | friendId)`, Wishlists and Wishes by `id`, Reservations by `wishId`.
- A path that ends a Reservation (a cancel, a dismiss, a Secret Wish's delete, a Friendship's end, a User's delete) locks it `for update` before it reads its Contributions, and a Contribution's insert or change holds its Reservation `for no key update` before it reads the other amounts: the end then waits for a Contribution under way, and tells its Friend, and two Contributions never pass the Purchase price together.
- A trigger or an `on delete cascade` locks after its statement: place the statement at the step of the rows the trigger or cascade reaches last.
- The `narrow_empty_audience` trigger is deferred: it updates the Wishlist at commit (ADR 0010), after every statement of the transaction. A path that fires it and locks Wishes locks the Wishlist `for update` itself first, before its Wishes, as a Friendship's end does (`apps/server/src/modules/friends/lib/queries.ts`).
- A diff that takes a lock, or moves one, adds a race test for each path it now crosses (ADR 0013, `vpr race`).

## Known exceptions

- A User's delete locks its Friendships, Audience rows, Wishlists and Wishes (steps 2 to 7, with its Wish pictures), then the Reservations it ends (step 8), before its cascade takes the `users` row. It upserts `contribution-cancelled` (step 10) after the delete; the Reservations it locked keep any Contribution from arriving in between; the limit paths take no lock after `users`, and the upsert touches only other Users' Notifications, so neither waits on it the other way.
- Notifications are upserted before Wishes in a Friendship's end and a Wishlist's or Wish's delete. Each path upserts its own kind, so the `(userId, kind, subjectId)` key keeps two of them off one row; a change that lets two paths upsert one kind moves both to step 10.

## Consequences

- A reviewer checks a new lock against one list, not against every path it may race.
- Each new table takes a place in this list in the PR that adds it.
