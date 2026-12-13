// Static files in /public are served automatically; this Worker handles the other routes.
import { site } from "./site.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const num = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const extra = await site(req, env, url); // gallery, blog, picks, admin
    if (extra) return extra;

    try {
      // GET /api/recaps/:id/photo -> the pet photo as a real JPEG (used for og:image)
      const ph = url.pathname.match(/^\/api\/recaps\/(\w{4,16})\/photo$/);
      if (req.method === "GET" && ph) {
        const row = await env.DB.prepare("SELECT photo FROM recaps WHERE id = ?").bind(ph[1]).first();
        if (!row || !row.photo) return new Response("Not found", { status: 404 });
        const bin = atob(row.photo.split(",")[1]);
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        return new Response(bytes, {
          headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400" },
        });
      }

      // GET /r/:id -> HTML with Open Graph tags for link previews, then sends people to the app
      const sh = url.pathname.match(/^\/r\/(\w{4,16})$/);
      if (req.method === "GET" && sh) {
        const r = await env.DB.prepare(
          "SELECT id, pet_name, zoomies, nap_hours, photo IS NOT NULL AS has_photo FROM recaps WHERE id = ?"
        ).bind(sh[1]).first();
        if (!r) return Response.redirect(url.origin + "/", 302);
        const title = esc(r.pet_name + "'s Pet Wrapped");
        const desc = esc(`${r.pet_name} logged ${r.zoomies} zoomies a month and naps ${r.nap_hours} hours a day. See the full year.`);
        const page = url.origin + "/r/" + r.id;
        const img = url.origin + (r.has_photo ? "/api/recaps/" + r.id + "/photo" : "/og.png");
        return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${title}</title>
<meta name="description" content="${desc}">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${page}">
${img ? `<meta property="og:image" content="${img}">` : ""}
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${desc}">
${img ? `<meta name="twitter:image" content="${img}">` : ""}
<script>location.replace("/#/r/${r.id}")</script></head>
<body><p><a href="/#/r/${r.id}">Open ${esc(r.pet_name)}'s recap</a></p></body></html>`, {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
        });
      }
    } catch (e) {
      return new Response("Server error", { status: 500 });
    }
    const m = url.pathname.match(/^\/api\/recaps(?:\/(\w{4,16}))?$/);
    if (!m) return json({ error: "Not found" }, 404);

    try {
      // GET /api/recaps/:id
      if (req.method === "GET" && m[1]) {
        const r = await env.DB.prepare("SELECT * FROM recaps WHERE id = ?").bind(m[1]).first();
        if (!r) return json({ error: "Recap not found" }, 404);
        if (r.vs_id) {
          r.vs = await env.DB.prepare(
            "SELECT id, pet_name, zoomies, nap_hours FROM recaps WHERE id = ?"
          ).bind(r.vs_id).first();
        }
        return json(r);
      }

      // POST /api/recaps
      if (req.method === "POST" && !m[1]) {
        // Per-IP limit, checked before the body is read. Skipped if the binding is absent.
        if (env.CREATE_LIMIT) {
          const { success } = await env.CREATE_LIMIT.limit({ key: req.headers.get("cf-connecting-ip") || "unknown" });
          if (!success) return json({ error: "Too many recaps at once. Wait a minute and try again." }, 429);
        }

        const b = await req.json().catch(() => null);
        if (!b || typeof b !== "object") return json({ error: "Invalid request" }, 400);
        const pet = text(b.pet_name, 40);
        if (!pet) return json({ error: "Pet name is required" }, 400);

        let photo = null;
        if (b.photo) {
          if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.photo) || b.photo.length > 400000)
            return json({ error: "Photo must be a JPEG under about 300 KB" }, 400);
          photo = b.photo;
        }

        // Only keep vs_id if that recap exists
        let vsId = null;
        if (typeof b.vs_id === "string" && /^\w{4,16}$/.test(b.vs_id)) {
          const other = await env.DB.prepare("SELECT id FROM recaps WHERE id = ?").bind(b.vs_id).first();
          if (other) vsId = other.id;
        }

        const id = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
        await env.DB.prepare(
          `INSERT INTO recaps (id, pet_name, species, owner, zoomies, nap_hours, nap_spot, enemy, snack, photo, vs_id, public)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          id, pet, text(b.species, 20) || "Pet", text(b.owner, 40),
          Math.round(num(b.zoomies, 0, 500)), num(b.nap_hours, 0, 24),
          text(b.nap_spot, 80), text(b.enemy, 60), text(b.snack, 60),
          photo, vsId, b.public === true ? 1 : 0
        ).run();
        return json({ id }, 201);
      }

      return json({ error: "Method not allowed" }, 405);
    } catch (e) {
      return json({ error: "Server error" }, 500);
    }
  },
};
