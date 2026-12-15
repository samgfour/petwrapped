# Pet Wrapped

Frontend (`public/index.html`) + Cloudflare Worker (`worker.js`) + D1 (`schema.sql`).

```bash
npm i -g wrangler && wrangler login
wrangler d1 create pet-wrapped-db          # copy database_id into wrangler.toml
wrangler d1 execute pet-wrapped-db --remote --file=schema.sql
wrangler deploy
```

## Upgrading an existing deployment
Run the migration once, before deploying the new code:
```bash
wrangler d1 execute pet-wrapped-db --remote --file=migration-001.sql
wrangler secret put ADMIN_PASSWORD     # use a long password
wrangler deploy
```
New installs: run `schema.sql` (not the migration), deploy, then set the secret.

## Blog, picks and gallery
- Editor: `/#/admin` (password above). Write and publish articles, add picks, hide or delete gallery wraps.
- Public pages: `/blog`, `/picks`, `/#/gallery`, `/privacy`.
- Photo uploads: run `migration-003.sql` once in the D1 console (new installs have it in `schema.sql`).
- Stats: run `migration-002.sql` once in the D1 console (new installs already have it in `schema.sql`).
- Set `CONTACT_EMAIL` in `wrangler.toml`; delete a wrap from the editor under "Remove a wrap".
- Amazon links: paste your Associates link as it is, not through a link shortener that hides Amazon. Don't show prices, and use your own photos rather than saved Amazon images.

Local dev (put `ADMIN_PASSWORD=...` in a `.dev.vars` file):
```bash
wrangler d1 execute pet-wrapped-db --local --file=schema.sql
wrangler dev
```

Share links look like `https://your-worker.workers.dev/r/ab12cd34`. The Worker serves Open Graph tags (title, stats, pet photo) for link previews, then redirects people to the recap.
Compare links look like `/#/new/ab12cd34` (the "Make yours" button on a recap).

`POST /api/recaps` is limited to 10 requests per minute per IP (`[[ratelimits]]` in `wrangler.toml`, needs wrangler 4.36.0+). The limit is approximate and counted per Cloudflare location, so add Turnstile if bots become a problem.
