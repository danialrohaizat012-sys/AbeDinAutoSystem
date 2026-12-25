// V249: Balasan manual dari Inbox – laluan paling laju. Tiada "sedang menaip", tiada tunggu. (AI & kempen kekal guna wa-manager.)
// verify_jwt = false; pengesahan sendiri: JWT staff disahkan oleh PostgREST melalui rpc wa_allowed.
const URL_ = Deno.env.get("SUPABASE_URL")!, SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const db = async (path: string, method = "GET", body?: unknown, prefer = "return=minimal", key = SVC, jwt = SVC) => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { method, headers: { apikey: key, authorization: "Bearer " + jwt, "content-type": "application/json", prefer }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch (_) { /* kosong */ }
  return { ok: r.ok, status: r.status, j };
};
const allowed = async (jwt: string) => jwt.split(".").length === 3 && (await db("rpc/wa_allowed", "POST", {}, "", ANON, jwt)).j === true;
const uidOf = (jwt: string) => { try { return JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || null; } catch (_) { return null; } };
let cfg: { base: string; key: string; at: number } | null = null;
async function config() {
  if (cfg && Date.now() - cfg.at < 300e3) return cfg;
  const { j } = await db("rpc/waha_config_get", "POST", {}, "");
  if (!j?.base_url) throw new Error("Tetapan WAHA belum diisi.");
  return cfg = { base: String(j.base_url).replace(/\/+$/, ""), key: j.api_key || "", at: Date.now() };
}
const bg = (p: Promise<unknown>) => { const q = p.catch((e) => console.error("bg:", String(e))); (globalThis as any).EdgeRuntime?.waitUntil?.(q); };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const t0 = Date.now();
  try {
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const b = await req.json().catch(() => ({}));
    if (b.ping) { // dipanggil bila chat dibuka: hidupkan server & sambungan WAHA supaya Hantar terus laju
      if (!(await allowed(jwt))) return json({ error: "Akses tidak dibenarkan." }, 403);
      const c = await config(), t1 = Date.now();
      await fetch(c.base + "/ping", { signal: AbortSignal.timeout(5000) }).then((r) => r.text()).catch(() => null);
      return json({ ok: true, waha_ms: Date.now() - t1, ms: Date.now() - t0 });
    }
    const id = String(b.contact || ""), text = String(b.text || "").trim().slice(0, 4000);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !text) return json({ error: "Mesej atau chat tidak sah." }, 400);
    const [ok, c, ct] = await Promise.all([allowed(jwt), config(), db(`wa_contacts?id=eq.${id}&select=id,session,chat_id,stage,tags,last_dir,last_msg_at`)]);
    if (!ok) return json({ error: "Akses tidak dibenarkan. Sila log masuk semula." }, 403);
    const k = ct.j?.[0]; if (!k || !/^\d+@c\.us$/.test(k.chat_id)) return json({ error: "Chat tidak dijumpai." }, 404);
    // Simpan dahulu supaya webhook tahu mesej ini dari sistem, dan AI yang sedang bersedia terus berhenti
    const mid = crypto.randomUUID();
    const ins = await db("wa_messages", "POST", { id: mid, session: k.session, chat_id: k.chat_id, direction: "out", body: text, sent_by: uidOf(jwt), auto: null });
    if (!ins.ok) return json({ error: "Mesej gagal disimpan. Belum dihantar." }, 500);
    const t1 = Date.now();
    const r = await fetch(c.base + "/api/sendText", { method: "POST", headers: { "content-type": "application/json", accept: "application/json", ...(c.key ? { "X-Api-Key": c.key } : {}) }, body: JSON.stringify({ session: k.session, chatId: k.chat_id, text }), signal: AbortSignal.timeout(20000) })
      .then(async (x) => ({ ok: x.ok, status: x.status, t: await x.text() })).catch((e) => ({ ok: false, status: 0, t: String(e?.message || e) }));
    const t2 = Date.now();
    if (!r.ok) { // jika sebenarnya sampai, webhook WAHA akan rekod semula
      cfg = null; await db(`wa_messages?id=eq.${mid}`, "DELETE");
      return json({ error: `WAHA ${r.status}: ${r.t.replace(/<[^>]+>/g, " ").slice(0, 160)}` }, 502);
    }
    let wid: any = null; try { const j = JSON.parse(r.t); wid = j?.id?._serialized || j?.id || null; } catch (_) { /* */ }
    const upd: Record<string, unknown> = { unread: 0 };
    const followup = !k.last_msg_at || k.last_dir === "out" || Date.now() - new Date(k.last_msg_at).getTime() > 12 * 3600e3;
    if (followup && !["booking", "beli"].includes(k.stage)) upd.tags = (k.tags || []).filter((x: string) => x !== "perlu-staff");
    const kemas = db(`wa_contacts?id=eq.${id}`, "PATCH", upd);
    if (typeof wid === "string") bg(db(`wa_messages?id=eq.${mid}`, "PATCH", { waha_id: wid }));
    await kemas;
    console.log(JSON.stringify({ hantar_ms: Date.now() - t0, sebelum: t1 - t0, waha: t2 - t1 }));
    return json({ ok: true, ms: Date.now() - t0, waha_ms: t2 - t1 });
  } catch (e) { return json({ error: String((e as Error)?.message || e) }, 500); }
});
