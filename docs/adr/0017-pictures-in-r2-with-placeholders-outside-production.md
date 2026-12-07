# Pictures live in Cloudflare R2, with placeholders outside production

Wish pictures make pictures too large for Postgres (ADR 0012). A Wish picture is a WebP that fits inside 1200×1200, about 100 KB; R2's free tier holds 10 GB with no egress charge, so about 100,000 of them. Profile pictures and Wish pictures both live in one R2 bucket, `zenvie`, in the EU jurisdiction, for production only. Every picture keeps a URL that carries its hash and is cached forever; how that URL is served is ADR 0018's.

## Considered Options

- Neon Object Storage: branched with each Deploy Preview, but its egress counts against the Free plan's 5 GB a month, where R2's is free.
- Netlify Blobs: not branched either, and its credit cost is not documented.
- A preview bucket, or a prefix per branch in the production bucket: a second bucket to keep, or preview builds holding keys that can write production objects.

## Consequences

- Outside production (Deploy Previews, local development, tests) the file store is a placeholder: an upload succeeds and stores nothing, the seed's pictures are static files of the app, and the URL builder points at them. An R2-only bug shows first in production; a real local store (MinIO or similar) is left for later.
- The R2 keys live in Netlify's production context only, so no preview build can write production objects. The bucket's EU jurisdiction gives it an endpoint of its own (`R2_ENDPOINT`), not R2's default one.
- The server checks every upload again, as ADR 0012 required. A pasted picture address is fetched by the server, never the browser, and only from public addresses, within 5 MB and 10 s, and only an image; a fetch that fails saves the Wish without a picture.
- Keys are scoped to their owner (`wish/<wishId>/<hash>.webp`, `profile/<userId>/<hash>.webp`), so deleting one never breaks another's picture. Objects go after the database commits; for deletes Postgres does itself (the `users` cascade, ADR 0011's trigger), the app reads the keys first. A weekly scheduled function deletes keys no row references, for the deletes nobody reads keys for.
