// Static files in /public are served automatically; this Worker only handles /api/*.
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const num = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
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
        const b = await req.json();
        const pet = text(b.pet_name, 40);
        if (!pet) return json({ error: "Pet name is required" }, 400);

        let photo = null;
        if (b.photo) {
          if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.photo) || b.photo.length > 400000)
            return json({ error: "Photo must be a JPEG under about 300 KB" }, 400);
          photo = b.photo;
        }

        const id = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
        await env.DB.prepare(
          `INSERT INTO recaps (id, pet_name, species, owner, zoomies, nap_hours, nap_spot, enemy, snack, photo, vs_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          id, pet, text(b.species, 20) || "Pet", text(b.owner, 40),
          Math.round(num(b.zoomies, 0, 500)), num(b.nap_hours, 0, 24),
          text(b.nap_spot, 80), text(b.enemy, 60), text(b.snack, 60),
          photo, /^\w{4,16}$/.test(b.vs_id || "") ? b.vs_id : null
        ).run();
        return json({ id }, 201);
      }

      return json({ error: "Method not allowed" }, 405);
    } catch (e) {
      return json({ error: "Server error" }, 500);
    }
  },
};
