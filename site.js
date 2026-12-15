// Gallery, blog, picks and the admin API. worker.js calls site() first; it returns null for anything else.
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const text = (v, max) => String(v ?? "").trim().slice(0, max);
const httpUrl = (v) => (/^https?:\/\/[^\s"'<>]+$/i.test(v) ? v : "");
const isAmazon = (u) => /^https?:\/\/([\w-]+\.)*(amazon\.[a-z.]+|amzn\.(to|eu|asia))(\/|$|\?)/i.test(u);
const DISCLOSURE = "As an Amazon Associate I earn from qualifying purchases.";

/* ---------- post formatting: ## heading, - list, **bold**, [link](url), ![alt](image url) ---------- */
const bold = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
function inline(s) {
  const re = /(!?)\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g;
  let out = "", last = 0, m;
  while ((m = re.exec(s))) {
    out += bold(s.slice(last, m.index));
    const [, img, label, url] = m;
    out += img
      ? `<img src="${esc(url)}" alt="${esc(label)}" loading="lazy">`
      : `<a href="${esc(url)}" rel="${isAmazon(url) ? "sponsored nofollow " : ""}noopener" target="_blank">${bold(label)}</a>`;
    last = re.lastIndex;
  }
  return out + bold(s.slice(last));
}
const format = (body) =>
  String(body).replace(/\r/g, "").split(/\n{2,}/).map((b) => {
    const t = b.trim();
    if (!t) return "";
    if (t.startsWith("## ")) {
      const [head, ...rest] = t.split("\n");
      return `<h2>${inline(head.slice(3))}</h2>` + format(rest.join("\n"));
    }
    const lines = t.split("\n");
    if (lines.every((l) => l.startsWith("- "))) return `<ul>${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`;
    return `<p>${lines.map(inline).join("<br>")}</p>`;
  }).join("");

// article pages only
const SHARE = `<p><button type="button" class="btn" data-invite>Share this article</button></p>
<script>
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-invite]");
  if (!b) return;
  const url = location.origin + location.pathname;
  fetch("/api/event", { method: "POST", keepalive: true, body: '{"name":"invite"}' }).catch(() => {});
  try {
    if (navigator.share) await navigator.share({ title: document.title, url });
    else { await navigator.clipboard.writeText(url); b.textContent = "Link copied"; }
  } catch {}
});
</script>`;

/* ---------- server-rendered pages (so articles get search results and link previews) ---------- */
function page({ title, desc, url, image, body, status = 200, share = false }) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image || new URL("/og.png", url).href)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#ffe45e">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,700;12..96,800&display=swap" rel="stylesheet">
<style>
:root{--ink:#1e1a2e;--pink:#ff6b9a;--butter:#ffe45e}
*{box-sizing:border-box}
body{margin:0;font-family:"Bricolage Grotesque",system-ui,sans-serif;background:var(--butter);color:var(--ink);font-size:18px;line-height:1.55;overflow-wrap:break-word}
.wrap{max-width:680px;margin:0 auto;padding:24px 20px 64px}
nav{display:flex;flex-wrap:wrap;gap:14px;font-weight:700;margin-bottom:24px}
a{color:inherit}
h1{font-size:clamp(2.2rem,8vw,3.4rem);line-height:1;letter-spacing:-.03em;margin:0 0 14px}
.card{background:#fff;border:3px solid var(--ink);border-radius:18px;box-shadow:6px 6px 0 var(--ink);padding:22px;margin-bottom:22px}
.card h2{margin:0 0 6px;line-height:1.1}
.brand{font-weight:800;margin-bottom:14px}
.brand::before{content:"";display:inline-block;width:1.6em;height:1.6em;margin-right:.45em;vertical-align:-.45em;background:url(/favicon.svg) center/contain no-repeat}
img{max-width:100%;height:auto;border-radius:12px}
.btn{font:inherit;cursor:pointer;color:var(--ink);display:inline-block;font-weight:800;text-decoration:none;border:3px solid var(--ink);background:var(--pink);padding:10px 18px;border-radius:999px}
.note{font-size:.9rem;font-weight:700}
</style></head><body><div class="wrap">
<div class="brand">Pet Wrapped</div>
<nav><a href="/">Make a wrap</a><a href="/#/gallery">Gallery</a><a href="/blog">Blog</a><a href="/picks">Pet picks</a></nav>
${body}
${share ? SHARE : ""}
<p class="note"><a href="/privacy">Privacy</a></p>
</div></body></html>`, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": status === 200 ? "public, max-age=60" : "no-store" } });
}

async function blog(env, url, slug) {
  if (!slug) {
    const n = Math.max(1, parseInt(url.searchParams.get("page"), 10) || 1);
    const { results } = await env.DB.prepare(
      "SELECT slug, title, cover, substr(body, 1, 400) AS start, created_at FROM posts WHERE published = 1 ORDER BY created_at DESC, id DESC LIMIT 11 OFFSET ?"
    ).bind((n - 1) * 10).all();
    const cards = results.slice(0, 10).map((p) => `<article class="card">
${p.cover ? `<img src="${esc(p.cover)}" alt="">` : ""}
<h2><a href="/blog/${esc(p.slug)}">${esc(p.title)}</a></h2><p>${esc(excerpt(p.start))}</p></article>`).join("");
    return page({
      title: "Pet Wrapped blog", desc: "Articles about life with pets.", url: url.origin + "/blog",
      body: `<h1>The blog</h1>${cards || "<p>No articles yet.</p>"}${results.length > 10 ? `<a class="btn" href="/blog?page=${n + 1}">Older articles</a>` : ""}`,
    });
  }
  const p = await env.DB.prepare("SELECT * FROM posts WHERE slug = ? AND published = 1").bind(slug).first();
  if (!p) return notFound(url);
  const amazon = [...p.body.matchAll(/\]\((https?:\/\/[^\s)]+)\)/g)].some((m) => isAmazon(m[1]));
  const date = new Date(p.created_at * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" });
  return page({
    title: p.title, desc: excerpt(p.body), url: url.origin + "/blog/" + p.slug, image: p.cover, share: true,
    body: `<article class="card"><h1>${esc(p.title)}</h1><p class="note">${date}</p>
${amazon ? `<p class="note">${DISCLOSURE}</p>` : ""}
${p.cover ? `<img src="${esc(p.cover)}" alt="">` : ""}${format(p.body)}</article>
<a class="btn" href="/">Make your pet's wrap</a>`,
  });
}

const excerpt = (body) =>
  String(body).replace(/!\[[^\]]*\]\([^)]*\)?/g, "").replace(/\[([^\]]*)\]\([^)]*\)?/g, "$1").replace(/(^|\n)(## |- )|\*\*/g, "$1").replace(/\s+/g, " ").trim().slice(0, 160);

async function picks(env, url) {
  const { results } = await env.DB.prepare("SELECT * FROM picks ORDER BY created_at DESC, id DESC LIMIT 100").all();
  const cards = results.map((p) => `<article class="card">
${p.image ? `<img src="${esc(p.image)}" alt="">` : ""}
<h2>${esc(p.title)}</h2>${p.note ? `<p>${esc(p.note)}</p>` : ""}
<a class="btn" href="${esc(p.url)}" rel="sponsored nofollow noopener" target="_blank">${isAmazon(p.url) ? "View on Amazon" : "View product"}</a></article>`).join("");
  return page({
    title: "Pet picks", desc: "Pet products we recommend.", url: url.origin + "/picks",
    body: `<h1>Pet picks</h1><p class="note">${DISCLOSURE}</p>${cards || "<p>No picks yet.</p>"}`,
  });
}

const notFound = (url) =>
  page({ title: "Not found", desc: "Page not found", url: url.href, status: 404, body: `<h1>Page not found.</h1><a class="btn" href="/blog">Go to the blog</a>` });

/* ---------- privacy ---------- */
function privacy(env, url) {
  const mail = text(env.CONTACT_EMAIL, 120);
  const contact = mail
    ? `Email <a href="mailto:${esc(mail)}">${esc(mail)}</a> with the wrap's link and we will delete it.`
    : "A contact address for removal requests will be added here soon.";
  return page({
    title: "Privacy", desc: "What Pet Wrapped stores and how to remove it.", url: url.origin + "/privacy",
    body: `<article class="card"><h1>Privacy</h1>
<h2>What a wrap stores</h2><p>The pet's name, species, your name if you add it, the answers you type, the photo if you add one, and the date.</p>
<h2>Who can see it</h2><p>Anyone who has the wrap's link. It appears in the public gallery only if you tick the gallery box.</p>
<h2>Counting visits</h2><p>We keep daily totals of wrap views and taps on the share buttons and "Make yours". They are not linked to you, and we set no tracking cookies.</p>
<h2>On your device</h2><p>Text you type into a form is saved in your browser until you send it, so a dropped connection doesn't lose it.</p>
<h2>Other services</h2><p>Cloudflare hosts the site and uses your IP address to deliver it and to limit abuse. Fonts load from Google, which receives your IP address. If you follow a product link, that store has its own privacy policy and may set cookies.</p>
<h2>Removing a wrap</h2><p>${contact} Copies of the photo can stay cached for up to a day.</p></article>`,
  });
}

/* ---------- daily counters ---------- */
const TODAY = "date('now', '+3 hours')"; // Nairobi days
const WEEK = "date('now', '+3 hours', '-6 days')";
const EVENTS = ["view", "share", "make_yours", "invite"];

async function countEvent(req, env) {
  try {
    if (env.EVENT_LIMIT) {
      const { success } = await env.EVENT_LIMIT.limit({ key: req.headers.get("cf-connecting-ip") || "unknown" });
      if (!success) return new Response(null, { status: 429 });
    }
    const name = (await req.json().catch(() => null))?.name;
    if (!EVENTS.includes(name)) return new Response(null, { status: 400 });
    await env.DB.prepare(`INSERT INTO stats (day, name, n) VALUES (${TODAY}, ?, 1) ON CONFLICT(day, name) DO UPDATE SET n = n + 1`)
      .bind(name).run();
  } catch (e) { console.error(e); } // counting must never get in a visitor's way
  return new Response(null, { status: 204 });
}

async function stats(env) {
  const wraps = (where) => env.DB.prepare(`SELECT COUNT(*) AS made, COUNT(vs_id) AS challenge, COALESCE(SUM(public), 0) AS gallery FROM recaps ${where}`).bind().first();
  const events = async (where) => {
    const { results } = await env.DB.prepare(`SELECT name, SUM(n) AS n FROM stats ${where} GROUP BY name`).bind().all();
    return Object.fromEntries(results.map((r) => [r.name, r.n]));
  };
  const [w7, wAll, e7, eAll] = await Promise.all([
    wraps(`WHERE date(created_at, 'unixepoch', '+3 hours') >= ${WEEK}`), wraps(""),
    events(`WHERE day >= ${WEEK}`), events(""),
  ]);
  return json({ week: { ...w7, ...e7 }, all: { ...wAll, ...eAll } });
}

/* ---------- admin ---------- */
const hash = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function authorised(req, env) {
  if (!env.ADMIN_PASSWORD) return false; // no secret set means no access
  let given = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  try { given = decodeURIComponent(given); } catch { return false; }
  const [a, b] = await Promise.all([hash(given), hash(env.ADMIN_PASSWORD)]);
  return a.reduce((diff, x, i) => diff | (x ^ b[i]), 0) === 0;
}

const slugify = (title) =>
  title.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, "") || "post";

async function admin(req, env, path) {
  if (!(await authorised(req, env))) {
    if (env.ADMIN_LIMIT) {
      const { success } = await env.ADMIN_LIMIT.limit({ key: req.headers.get("cf-connecting-ip") || "unknown" });
      if (!success) return json({ error: "Too many attempts. Wait a minute." }, 429);
    }
    return json({ error: env.ADMIN_PASSWORD ? "Wrong password" : "Set the ADMIN_PASSWORD secret first (see README)" }, 401);
  }
  if (path === "/api/admin/stats" && req.method === "GET") return stats(env);
  const [, kind, id] = path.match(/^\/api\/admin\/(posts|picks|wraps|images)(?:\/(\w{1,16}))?$/) || [];
  if (!kind) return json({ error: "Not found" }, 404);
  const method = req.method;
  const b = method === "POST" || method === "PUT" ? await req.json().catch(() => null) : null;
  if ((method === "POST" || method === "PUT") && (!b || typeof b !== "object")) return json({ error: "Invalid request" }, 400);

  if (kind === "images") {
    if (method !== "POST" || id) return json({ error: "Method not allowed" }, 405);
    const data = typeof b.data === "string" ? b.data : "";
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data) || data.length > 700000)
      return json({ error: "Photo must be a JPEG under about 500 KB" }, 400);
    const imgId = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    await env.DB.prepare("INSERT INTO images (id, data) VALUES (?, ?)").bind(imgId, data).run();
    return json({ url: new URL(req.url).origin + "/img/" + imgId }, 201);
  }

  if (kind === "wraps") {
    if (method === "GET" && !id) {
      const { results } = await env.DB.prepare("SELECT id, pet_name, owner FROM recaps WHERE public = 1 ORDER BY created_at DESC LIMIT 100").all();
      return json(results);
    }
    if (method === "PUT" && id) { // hide from the gallery; the share link keeps working
      await env.DB.prepare("UPDATE recaps SET public = 0 WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
    if (method === "DELETE" && id) {
      if (!(await env.DB.prepare("SELECT id FROM recaps WHERE id = ?").bind(id).first())) return json({ error: "No wrap has that link" }, 404);
      await env.DB.prepare("DELETE FROM recaps WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
  }

  if (kind === "posts") {
    if (method === "GET" && !id) {
      const { results } = await env.DB.prepare("SELECT * FROM posts ORDER BY created_at DESC, id DESC LIMIT 100").all();
      return json(results);
    }
    if (method === "DELETE" && id) {
      await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
    if ((method === "POST" && !id) || (method === "PUT" && id)) {
      const title = text(b.title, 120), body = text(b.body, 40000);
      const cover = httpUrl(text(b.cover, 500)), published = b.published === true ? 1 : 0;
      if (!title || !body) return json({ error: "Title and article text are required" }, 400);
      if (text(b.cover, 500) && !cover) return json({ error: "Cover image must be a full https:// address" }, 400);
      if (id) { // the slug stays the same so shared links don't break
        await env.DB.prepare("UPDATE posts SET title = ?, body = ?, cover = ?, published = ? WHERE id = ?")
          .bind(title, body, cover, published, id).run();
        return json({ ok: true });
      }
      let slug = slugify(title);
      if (await env.DB.prepare("SELECT id FROM posts WHERE slug = ?").bind(slug).first())
        slug += "-" + crypto.randomUUID().slice(0, 4);
      await env.DB.prepare("INSERT INTO posts (slug, title, body, cover, published) VALUES (?, ?, ?, ?, ?)")
        .bind(slug, title, body, cover, published).run();
      return json({ ok: true }, 201);
    }
  }

  if (kind === "picks") {
    if (method === "GET" && !id) {
      const { results } = await env.DB.prepare("SELECT * FROM picks ORDER BY created_at DESC, id DESC LIMIT 100").all();
      return json(results);
    }
    if (method === "DELETE" && id) {
      await env.DB.prepare("DELETE FROM picks WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }
    if ((method === "POST" && !id) || (method === "PUT" && id)) {
      const title = text(b.title, 120), link = httpUrl(text(b.url, 1000)), image = httpUrl(text(b.image, 500));
      if (!title || !link) return json({ error: "Product name and a full https:// link are required" }, 400);
      if (id) {
        await env.DB.prepare("UPDATE picks SET title = ?, url = ?, image = ?, note = ? WHERE id = ?")
          .bind(title, link, image, text(b.note, 500), id).run();
        return json({ ok: true });
      }
      await env.DB.prepare("INSERT INTO picks (title, url, image, note) VALUES (?, ?, ?, ?)")
        .bind(title, link, image, text(b.note, 500)).run();
      return json({ ok: true }, 201);
    }
  }
  return json({ error: "Method not allowed" }, 405);
}

export async function site(req, env, url) {
  const path = url.pathname.replace(/(.)\/$/, "$1");
  try {
    if (path.startsWith("/api/admin/")) return await admin(req, env, path);
    if (path === "/api/event" && req.method === "POST") return await countEvent(req, env);
    if (req.method !== "GET") return null;
    if (path === "/api/gallery") {
      const n = Math.max(1, parseInt(url.searchParams.get("page"), 10) || 1);
      const { results } = await env.DB.prepare(
        "SELECT id, pet_name, species, zoomies, nap_hours, photo IS NOT NULL AS has_photo FROM recaps WHERE public = 1 ORDER BY created_at DESC, id LIMIT 25 OFFSET ?"
      ).bind((n - 1) * 24).all();
      return json({ wraps: results.slice(0, 24), more: results.length > 24 });
    }
    const im = path.match(/^\/img\/(\w{8,16})$/);
    if (im) {
      const row = await env.DB.prepare("SELECT data FROM images WHERE id = ?").bind(im[1]).first();
      if (!row) return new Response("Not found", { status: 404 });
      const bytes = Uint8Array.from(atob(row.data.split(",")[1]), (c) => c.charCodeAt(0));
      return new Response(bytes, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" } });
    }
    if (path === "/picks") return await picks(env, url);
    if (path === "/privacy") return privacy(env, url);
    const m = path.match(/^\/blog(?:\/([a-z0-9-]{1,80}))?$/);
    if (m) return await blog(env, url, m[1]);
    return null;
  } catch (e) {
    console.error(e);
    return path.startsWith("/api/") ? json({ error: "Server error" }, 500) : new Response("Server error", { status: 500 });
  }
}
