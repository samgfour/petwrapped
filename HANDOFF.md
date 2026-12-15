# Pet Wrapped: project handoff

Shareable "Spotify Wrapped for pets". Users enter a few pet stats and a photo, get a tap-through story recap and a share link.
Stack: Cloudflare Worker + D1 + one static HTML file (no build step). Deployed with wrangler.

## Files
- public/index.html  Whole frontend (vanilla JS, hash routing, inline CSS)
- worker.js          API + share-preview route
- schema.sql         D1 tables `recaps`, `posts`, `picks` (new installs)
- site.js            Gallery API, /blog, /picks, admin API (imported by worker.js)
- migration-001.sql  One-time upgrade for databases created before gallery/blog/picks
- seed.sql           Two practice blog drafts for testing the editor (optional)
- wrangler.toml      Worker config, static assets from ./public, D1 binding `DB` (database_id is a placeholder)
- README.md          Deploy commands

## Routes
Frontend (hash): `#/new` create form, `#/new/:id` create with a friend's recap to beat, `#/r/:id` story view.
Worker:
- POST /api/recaps              create (validates, JPEG data-URL photo <= ~300 KB), returns {id}
- GET  /api/recaps/:id          recap, plus `vs` (the compared recap) if vs_id set
- GET  /api/recaps/:id/photo    photo as image/jpeg (used for og:image)
- GET  /r/:id                   HTML with Open Graph/Twitter tags, then JS redirect to /#/r/:id
Share links use /r/:id so previews work.
Added: hash `#/gallery`, `#/admin`; Worker `GET /api/gallery?page=`, server-rendered `/blog`, `/blog/:slug`, `/picks`, and `/api/admin/{posts,picks,wraps}` (Bearer ADMIN_PASSWORD secret, URI-encoded).

## Data model (recaps)
id, pet_name, species, owner, zoomies, nap_hours, nap_spot, enemy, snack, photo (base64 TEXT), vs_id, created_at, public.
posts: id, slug, title, body, cover, published, created_at. picks: id, title, url, image, note, created_at.

## Behavior
- Photo resized client-side to max 480px JPEG q0.7 before upload.
- Personality type is computed client-side from zoomies/nap_hours, first match wins (Turbo Napper, Chaos Goblin, Professional Napper, Always On Patrol, Cardio Enthusiast, Wide-Awake Watcher, Quiet Dignitary). Taglines quote the pet's numbers; slide wording is fixed, not random.
- Story: 6 slides (intro, zoomies, naps, enemy, personality, share + "Make yours" compare loop). Tap left third = back, else next; arrow keys work.
- All user text is escaped on render.
- Creating is rate limited: 10 requests per minute per IP via the `CREATE_LIMIT` binding (429 with a message). Skipped if the binding is absent. Needs wrangler 4.36.0+.
- Bad request bodies return 400. A `vs_id` that doesn't match a recap is stored as null.

## Gallery, blog, picks
- Gallery is opt-in (checkbox, default off). Admin "Hide" removes from gallery only; the share link keeps working.
- Post bodies use a small markup (##, - list, **bold**, links, images), escaped before formatting. Slug is fixed once created.
- Merch decision: no checkout; recommend products with Amazon affiliate links, with disclosure. No prices shown.
- Images in posts/picks are external URLs (no uploads yet).

Picks can be edited after posting (PUT /api/admin/picks/:id; Edit button in the editor).

Photo uploads: editor uploads (cropped client-side to exactly 1200x800, 3:2, centered, JPEG q0.8) go to D1 table `images` via POST /api/admin/images and are served at /img/:id (cached 1 year); the returned absolute URL is stored in cover/pick image/article markup. Orphaned images are not cleaned up. Move to R2 if storage grows.

## Autosave
Article editor, picks form and wrap form save to localStorage on every input (keys `draft:post:<id|new>`, `draft:current`, `draft:pick`, `draft:wrap`) and clear after a successful send. Photo and password are not saved. A lost connection no longer signs the admin out. No service worker, so the page itself needs a connection to load.
Deploys happen by pushing to Git (Cloudflare builds it); D1 SQL and secrets are done in the Cloudflare dashboard. Live site: petwrapped.top.

## Stats and privacy
`stats(day, name, n)` table (migration-002.sql): daily view/share/make_yours/invite totals (invite = "Share this article" button, on blog article pages only; wraps have their own "Share recap". Don't add share buttons elsewhere) via `POST /api/event`, Nairobi days; wrap counts come from `recaps`. `GET /api/admin/stats`. `/privacy` is server-rendered and uses the `CONTACT_EMAIL` var (empty until set). Admin can delete any wrap by link. Keep the privacy text in step with what the app stores.

## Design
Logo/icons in public/: favicon.svg/.ico, apple-touch-icon.png, icon-192/512.png, logo.svg (wordmark, Inter ExtraBold as paths), og.png (default share image; wraps with a photo still use the photo), site.webmanifest. index.html og tags hardcode https://petwrapped.top.
Playful color-block story slides. Tokens: ink #1e1a2e, grape #2b1b5e, pink #ff6b9a, mint #3ddba4, orange #ff8a3d, butter #ffe45e.
Font: Bricolage Grotesque (Google Fonts) with system fallback. Thick ink borders and offset shadows on the form card.

## Status
Run end to end locally (headless Chromium, SQLite standing in for D1, fake rate limiter), including the migration, gallery, admin, blog and picks. Not tested with wrangler, a real D1, Cloudflare's rate limiter or real devices.
To upgrade a live deployment: run migration-001.sql once, set ADMIN_PASSWORD, then deploy (see README).

## Not built yet / ideas
- Turnstile on POST /api/recaps, if bots get past the rate limit
- Move photos to R2 (store key, not base64)
- Branded 1200x630 share images per recap (e.g. workers-og)
- Payments: paid tier (no watermark, extra stat cards), printed photo book upsell
- Multiple photos, more stat cards, monthly "Pet Moments"
- Edit/delete recap, owner accounts
