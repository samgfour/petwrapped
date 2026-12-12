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

Share links look like `https://your-worker.workers.dev/#/r/ab12cd34`.
Compare links look like `/#/new/ab12cd34` (the "Make yours" button on a recap).

Before going public, add Cloudflare rate limiting or Turnstile on `POST /api/recaps`.
