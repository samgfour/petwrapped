# Pet Wrapped

Frontend (`public/index.html`) + Cloudflare Worker (`worker.js`) + D1 (`schema.sql`).

```bash
npm i -g wrangler && wrangler login
wrangler d1 create pet-wrapped-db          # copy database_id into wrangler.toml
wrangler d1 execute pet-wrapped-db --remote --file=schema.sql
wrangler deploy
```

Local dev:
```bash
wrangler d1 execute pet-wrapped-db --local --file=schema.sql
wrangler dev
```

Share links look like `https://your-worker.workers.dev/r/ab12cd34`. The Worker serves Open Graph tags (title, stats, pet photo) for link previews, then redirects people to the recap.
Compare links look like `/#/new/ab12cd34` (the "Make yours" button on a recap).

`POST /api/recaps` is limited to 10 requests per minute per IP (`[[ratelimits]]` in `wrangler.toml`, needs wrangler 4.36.0+). The limit is approximate and counted per Cloudflare location, so add Turnstile if bots become a problem.
