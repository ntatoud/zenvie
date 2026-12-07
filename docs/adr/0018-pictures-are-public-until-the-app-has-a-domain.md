# Pictures are public on R2's development URL until the app has a domain

Status: provisional, to be superseded once the app has a domain on Cloudflare.

The plan was a signed-in wall: a Worker on `files.<app domain>` serving the private bucket (ADR 0017) only to a browser carrying a cookie the app signs at Sign-in. Production runs on `zenvie.netlify.app`, and `netlify.app` is a public suffix: a cookie set there never reaches a host on another domain, and Safari and Firefox block it as a third-party cookie. Until the app has a domain of its own, the bucket is public on its `r2.dev` URL, and the app builds picture URLs from `R2_PUBLIC_URL`.

## Considered Options

- A same-origin proxy (`/files/*` on Netlify to the Worker): keeps the wall without a domain, but every picture passes through Netlify's bandwidth and an extra hop.
- Presigned GET URLs: no CDN, a Class B operation on every load, and URLs that change each day and empty the browser and offline caches.

## Consequences

- Anyone holding a picture's URL can load it, without signing in, Secret Wishes' among them. The URLs are unguessable (an id and a hash), and the Owner's client never receives a Secret Wish's.
- `r2.dev` is rate-limited and has no CDN cache: every load the browser has not cached is a Class B operation (10 million a month free). Each object is written with `Cache-Control: public, max-age=31536000, immutable`, so a browser asks for a version once.
- Moving to the wall changes where URLs point, not the keys: give the app a domain on Cloudflare, put the Worker on `files.<domain>`, turn the `r2.dev` URL off, and change `R2_PUBLIC_URL`. Pictures already linked from outside the app stop loading.
