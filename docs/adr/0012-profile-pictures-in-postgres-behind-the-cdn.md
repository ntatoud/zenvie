# Profile pictures live in Postgres, served through the CDN

Superseded by ADR 0017: pictures move to Cloudflare R2, and the parts below on `user_pictures` and Neon no longer hold.

A Profile picture is a 256×256 WebP the browser makes before upload, about 15 KB, so 10,000 Users hold about 150 MB. It costs least to keep the bytes in Postgres, in their own table (`user_pictures`, one row per User, cascading on the User's delete), with only a hash of them on `user`. Every list that reads a User builds the picture's URL from that hash without loading the bytes. A picture is served at a URL that carries its hash, cached forever by Netlify's CDN, so Neon is read once per version and per edge.

## Considered Options

- Neon Object Storage: branched with the database as Postgres is, with 5 GB on the Free plan rather than 1 GB, but its egress counts against the same 5 GB a month, and it adds a bucket, keys and an SDK for no saving at this size.
- Netlify Blobs: included in the plan, but not branched, so Deploy Previews and production would share one store, and its credit cost is not documented.
- The bytes as a column of `user`: every read of a whole User row, a Session's among them, would carry them, and `user` belongs to auth (ADR 0001).

## Consequences

- Neon's Free plan allows 1 GB of storage and 5 GB of egress a month per project; past the egress, compute stops until the next period. The CDN cache is what keeps pictures within it: their response must stay `immutable` and their URL must change with their bytes.
- The server checks every upload again (WebP, 256×256, 200 KB at most) and does not trust the browser's resize: an unchecked upload would grow the database.
- If pictures grow, in size or in count, move the bytes to Neon Object Storage and keep the hash on `user`: the URLs and the CDN stay as they are.
