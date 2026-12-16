// Abe Din Auto – Edge Function wa-manager (V191)
// Laluan (verify_jwt = false; pengesahan sendiri):
//  1) POST + Authorization: Bearer <JWT staff> -> tindakan dashboard (sesi, QR, inbox, sync, kempen)
//  2) POST ?hook=<token>  -> webhook WAHA (diteruskan juga oleh tiktok-wa-hook)
//  3) POST ?run=<token>   -> pusingan kempen (pg_cron setiap minit)
//  4) POST ?fix=<token>   -> semak/daftar webhook pada semua sesi
// Pratonton, last_dir, first_in_at, last_in_at dikemas kini oleh trigger wa_msg_after.
// Tiada hantaran pukal kepada orang yang tak pernah mesej kedai: penerima mesti ada last_in_at dan tidak opted_out.
import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SESSION = /^[a-z0-9_-]{1,32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SELF = Deno.env.get("SUPABASE_URL")! + "/functions/v1/wa-manager";

async function waha() {
  const { data: cfg } = await admin.rpc("waha_config_get");
  if (!cfg?.base_url) throw new Error("Tetapan WAHA belum diisi (URL server WAHA).");
  const base = String(cfg.base_url).replace(/\/+$/, "");
  const H: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (cfg.api_key) H["X-Api-Key"] = cfg.api_key;
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: H, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch (_) { /* bukan JSON */ }
    return { ok: r.ok, status: r.status, json: j, text: t.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200) };
  };
  return { call, cfg };
}
const phoneOf = (chatId: string) => (chatId.match(/^(\d+)@/)?.[1]) || "";
const hookConfig = async () => {
  const { data } = await admin.from("wa_settings").select("hook_token").eq("id", 1).single();
  return { url: `${SELF}?hook=${data!.hook_token}`, events: ["message.any", "session.status"] };
};
async function fixHooks(call: any) {
  const want = await hookConfig(); const fixed: string[] = [], failed: string[] = [];
  const { data: all } = await admin.from("wa_sessions").select("session");
  for (const x of all || []) {
    const g = await call("GET", "/api/sessions/" + x.session);
    const hooks: any[] = g.json?.config?.webhooks || [];
    if (hooks.some((h) => h.url === want.url && (h.events || []).includes("message.any"))) continue;
    const merged = [...hooks.filter((h) => !String(h.url || "").includes("/wa-manager?hook=")), want];
    const r = await call("PUT", "/api/sessions/" + x.session, { name: x.session, config: { ...(g.json?.config || {}), webhooks: merged } });
    (r.ok ? fixed : failed).push(x.session + (r.ok ? "" : ":" + r.status));
  }
  return { ok: true, fixed, failed };
}
async function syncStatus(call: any, session: string) {
  const r = await call("GET", "/api/sessions/" + encodeURIComponent(session));
  const status = r.ok ? String(r.json?.status || "UNKNOWN") : r.status === 404 ? "NOT_FOUND" : "ERROR";
  const phone = String(r.json?.me?.id || "").match(/^(\d+)@/)?.[1] || null;
  await admin.from("wa_sessions").update({ status, phone, checked_at: new Date().toISOString() }).eq("session", session);
  return { status, phone };
}
const ensureContact = (session: string, chatId: string) =>
  admin.from("wa_contacts").upsert({ session, chat_id: chatId, phone: "+" + phoneOf(chatId) }, { onConflict: "session,chat_id", ignoreDuplicates: true });
async function sendText(call: any, session: string, chatId: string, text: string, by: string | null, auto: string | null) {
  await call("POST", "/api/startTyping", { session, chatId }).catch(() => null);
  await sleep(Math.min(6000, 1500 + text.length * 25 + Math.random() * 1500));
  await call("POST", "/api/stopTyping", { session, chatId }).catch(() => null);
  const r = await call("POST", "/api/sendText", { session, chatId, text });
  if (r.ok) {
    await ensureContact(session, chatId);
    await admin.from("wa_messages").insert({ session, chat_id: chatId, direction: "out", body: text, waha_id: r.json?.id?._serialized || r.json?.id || null, sent_by: by, auto });
    await admin.from("wa_contacts").update({ unread: 0 }).eq("session", session).eq("chat_id", chatId);
  }
  return r;
}
const firstName = (n: string) => String(n || "").trim().split(/\s+/)[0]?.slice(0, 25) || "tuan/puan";
// Spintext: {Hai|Salam|Assalamualaikum} -> satu pilihan rawak
const spin = (t: string) => { let s = String(t || ""); for (let i = 0; i < 5 && /\{[^{}]*\|[^{}]*\}/.test(s); i++) s = s.replace(/\{([^{}]*\|[^{}]*)\}/g, (_, o: string) => { const a = o.split("|"); return a[Math.floor(Math.random() * a.length)]; }); return s; };
const fill = (t: string, name: string) => spin(t).replace(/\{nama\}/gi, firstName(name));

async function inOpenHours() {
  const { data: s } = await admin.from("wa_settings").select("open_days,open_start,open_end").eq("id", 1).single();
  const myt = new Date(Date.now() + 8 * 3600e3), hm = myt.toISOString().slice(11, 16);
  return !!s && s.open_days.includes(myt.getUTCDay()) && hm >= String(s.open_start).slice(0, 5) && hm < String(s.open_end).slice(0, 5);
}

// ---------- Webhook WAHA ----------
// GOWS hantar pengirim sebagai @lid; cari nombor sebenar (SenderAlt / peta LID / API WAHA)
async function resolveChat(m: any, session: string, own: string | null) {
  const raw = String(m.fromMe ? m.to : m.from || "");
  if (/@g\.us$|@newsletter$|status@broadcast/.test(raw)) return null;
  const norm = (v: unknown) => { const x = String(v || "").match(/^(\d{8,15})(?::\d+)?@(c\.us|s\.whatsapp\.net)$/); return x && x[1] !== own ? x[1] + "@c.us" : null; };
  let c = norm(raw);
  if (c) return c;
  const lid = raw.endsWith("@lid") ? raw.replace(/:\d+@/, "@") : null;
  const info = m._data?.Info || {};
  for (const k of m.fromMe ? ["RecipientAlt", "ChatAlt", "DestinationAlt"] : ["SenderAlt", "ChatAlt"]) { c = norm(info[k]); if (c) break; }
  if (!c && lid) { const { data } = await admin.from("wa_lids").select("phone").eq("lid", lid).maybeSingle(); if (data?.phone) c = data.phone + "@c.us"; }
  if (!c && lid) { try { const { call } = await waha(); const r = await call("GET", `/api/${session}/lids/${encodeURIComponent(lid)}`); c = norm(r.json?.pn); } catch (_) { /* abaikan */ } }
  if (c && lid) await admin.from("wa_lids").upsert({ lid, phone: c.split("@")[0], updated_at: new Date().toISOString() });
  return c;
}
// Iklan Click-to-WhatsApp: cari externalAdReply (sourceID, title, sourceURL) dalam payload
function findAd(m: any) {
  const seen = new Set<unknown>(); let out: { id: string; title: string | null; url: string | null } | null = null;
  const walk = (o: any, d: number) => {
    if (out || !o || typeof o !== "object" || d > 9 || seen.has(o)) return; seen.add(o);
    const id = o.sourceID ?? o.sourceId ?? o.SourceID ?? o.source_id;
    const type = String(o.sourceType ?? o.SourceType ?? o.source_type ?? "ad").toLowerCase();
    if (id && type.includes("ad")) {
      out = { id: String(id).slice(0, 40), title: String(o.title ?? o.Title ?? o.body ?? o.Body ?? "").slice(0, 120) || null, url: String(o.sourceURL ?? o.sourceUrl ?? o.SourceURL ?? "").slice(0, 300) || null };
      return;
    }
    for (const v of Object.values(o)) if (v && typeof v === "object") walk(v, d + 1);
  };
  walk(m, 0);
  return out;
}

async function handleHook(ev: any) {
  const session = String(ev?.session || "");
  if (!SESSION.test(session)) return json({ ok: true });
  if (ev.event === "session.status") {
    await admin.from("wa_sessions").update({ status: String(ev.payload?.status || "UNKNOWN"), checked_at: new Date().toISOString() }).eq("session", session);
    return json({ ok: true });
  }
  if (ev.event !== "message" && ev.event !== "message.any") return json({ ok: true });
  const m = ev.payload || {};
  const { data: known } = await admin.from("wa_sessions").select("session,phone").eq("session", session).maybeSingle();
  if (!known) return json({ ok: true });
  const chatId = await resolveChat(m, session, known.phone);
  if (!chatId) return json({ ok: true, skip: "tiada_nombor" });
  const body = String(m.body || "").slice(0, 4000);
  await ensureContact(session, chatId);
  if (m.fromMe) { // mesej dihantar dari telefon / sistem
    const { count: same } = await admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("session", session).eq("chat_id", chatId).eq("direction", "out").eq("body", body).gte("created_at", new Date(Date.now() - 120e3).toISOString());
    if (!same) await admin.from("wa_messages").insert({ session, chat_id: chatId, direction: "out", body, waha_id: m.id || null }).then(() => null, () => null);
    await admin.from("wa_contacts").update({ unread: 0 }).eq("session", session).eq("chat_id", chatId);
    return json({ ok: true });
  }
  const { error: dup } = await admin.from("wa_messages").insert({ session, chat_id: chatId, direction: "in", body, waha_id: m.id || null });
  if (dup) return json({ ok: true });
  const name = String(m._data?.notifyName || m.notifyName || m._data?.Info?.PushName || "").slice(0, 80) || null;
  const { data: c } = await admin.from("wa_contacts").select("id,unread,name,opted_out,ad_id").eq("session", session).eq("chat_id", chatId).maybeSingle();
  if (!c) return json({ ok: true });
  const upd: Record<string, unknown> = { unread: (c.unread || 0) + 1 };
  if (!c.name && name) upd.name = name;
  const ad = c.ad_id ? null : findAd(m);
  if (ad) Object.assign(upd, { ad_id: ad.id, ad_title: ad.title, ad_url: ad.url });
  await admin.from("wa_contacts").update(upd).eq("id", c.id);
  if (/^\s*(stop|berhenti|unsubscribe)\s*$/i.test(body)) { await admin.from("wa_contacts").update({ opted_out: true }).eq("id", c.id); return json({ ok: true }); }
  if (c.opted_out) return json({ ok: true });
  const { data: rules } = await admin.from("wa_autoreplies").select("*").eq("active", true).or(`session.is.null,session.eq.${session}`);
  const open = await inOpenHours(), low = body.toLowerCase();
  const rule = (rules || []).find((r: any) => (!r.only_outside_hours || !open) && (r.keywords.length === 0 ? r.only_outside_hours : r.keywords.some((k: string) => k && low.includes(k.toLowerCase()))));
  if (!rule) return json({ ok: true });
  const { count } = await admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("session", session).eq("chat_id", chatId).eq("auto", "reply").gte("created_at", new Date(Date.now() - 6 * 3600e3).toISOString());
  if ((count || 0) > 0) return json({ ok: true });
  const { call } = await waha();
  await sendText(call, session, chatId, fill(rule.reply, name || c.name || ""), null, "reply");
  return json({ ok: true, replied: rule.id });
}

// ---------- Pusingan kempen (maks. satu mesej setiap panggilan) ----------
async function runCampaigns() {
  if (!(await inOpenHours())) return json({ skip: "luar_waktu" });
  const { data: camps } = await admin.from("wa_campaigns").select("*").eq("status", "running").order("created_at").limit(5);
  if (!camps?.length) return json({ skip: "tiada_kempen" });
  const { call } = await waha();
  for (const c of camps) {
    if (c.rest_until && new Date(c.rest_until).getTime() > Date.now()) continue;
    if (c.next_at && new Date(c.next_at).getTime() > Date.now()) continue;
    const st = await syncStatus(call, c.session);
    if (st.status !== "WORKING") continue;
    const { data: recs } = await admin.from("wa_campaign_recipients").select("id,contact_id").eq("campaign_id", c.id).eq("status", "pending").limit(1);
    const rec = recs?.[0];
    if (!rec) { await admin.from("wa_campaigns").update({ status: "done" }).eq("id", c.id); continue; }
    const { data: ct } = await admin.from("wa_contacts").select("*").eq("id", rec.contact_id).single();
    if (!ct || ct.opted_out || !ct.last_in_at) { await admin.from("wa_campaign_recipients").update({ status: "skipped", error: "Tidak layak (opted out / tak pernah mesej kedai)" }).eq("id", rec.id); continue; }
    const text = fill(c.templates[Math.floor(Math.random() * c.templates.length)], ct.name || "");
    const r = await sendText(call, c.session, ct.chat_id, text, c.created_by, "campaign");
    await admin.from("wa_campaign_recipients").update({ status: r.ok ? "sent" : "failed", error: r.ok ? null : r.text, sent_at: new Date().toISOString() }).eq("id", rec.id);
    const sent = c.sent_in_batch + 1, restNow = sent >= c.batch_size;
    const gap = c.gap_min + Math.random() * Math.max(0, c.gap_max - c.gap_min);
    await admin.from("wa_campaigns").update({
      sent_in_batch: restNow ? 0 : sent,
      rest_until: restNow && c.rest_min > 0 ? new Date(Date.now() + c.rest_min * 60e3).toISOString() : null,
      next_at: new Date(Date.now() + gap * 60e3).toISOString(),
      status: r.ok ? "running" : "paused", // berhenti jika WAHA gagal
    }).eq("id", c.id);
    return json({ ok: r.ok, campaign: c.id });
  }
  return json({ skip: "tiada_kerja" });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const url = new URL(req.url);
    const hook = url.searchParams.get("hook"), run = url.searchParams.get("run"), fix = url.searchParams.get("fix");
    if (hook || run || fix) {
      const { data: ok } = await admin.rpc("wa_hook_check", { p_token: hook || run || fix });
      if (ok !== true) return new Response("Forbidden", { status: 403 });
      if (fix) return json(await fixHooks((await waha()).call));
      return hook ? await handleHook(await req.json().catch(() => ({}))) : await runCampaigns();
    }
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user?.id) return json({ error: "Sila log masuk semula." }, 401);
    const uid = u.user.id;
    const { data: prof } = await admin.from("profiles").select("role,enabled,permissions").eq("id", uid).maybeSingle();
    const isOwner = prof?.enabled === true && prof.role === "owner";
    if (!(isOwner || (prof?.enabled === true && prof.permissions?.wa === true))) return json({ error: "Akses tidak dibenarkan." }, 403);
    const b = await req.json().catch(() => ({}));
    const ownerOnly = () => { if (!isOwner) throw new Error("Hanya owner."); };
    const sess = () => { const s = String(b.session || ""); if (!SESSION.test(s)) throw new Error("Nama sesi tidak sah (huruf kecil, nombor, - atau _)."); return s; };
    const { call } = await waha();

    switch (b.action) {
      case "session_add": {
        ownerOnly(); const s = sess();
        const label = String(b.label || s).slice(0, 60);
        await admin.from("wa_sessions").upsert({ session: s, label }, { onConflict: "session" });
        const want = await hookConfig();
        const ex = await call("GET", "/api/sessions/" + s);
        const hooks = [...((ex.json?.config?.webhooks || []) as any[]).filter((h) => !String(h.url || "").includes("/wa-manager?hook=")), want];
        const r = ex.ok ? await call("PUT", "/api/sessions/" + s, { name: s, config: { ...(ex.json?.config || {}), webhooks: hooks } }) : await call("POST", "/api/sessions", { name: s, start: true, config: { webhooks: [want] } });
        if (!r.ok) return json({ error: `WAHA ${r.status}: ${r.text}` }, 502);
        return json({ ok: true, ...(await syncStatus(call, s)) });
      }
      case "session_start": { ownerOnly(); const s = sess(); const r = await call("POST", `/api/sessions/${s}/start`); if (!r.ok && r.status !== 422) return json({ error: `WAHA ${r.status}: ${r.text}` }, 502); await sleep(1500); return json({ ok: true, ...(await syncStatus(call, s)) }); }
      case "session_logout": { ownerOnly(); const s = sess(); await call("POST", `/api/sessions/${s}/logout`); await sleep(1000); return json({ ok: true, ...(await syncStatus(call, s)) }); }
      case "session_remove": { ownerOnly(); const s = sess(); await call("DELETE", `/api/sessions/${s}`); await admin.from("wa_sessions").delete().eq("session", s); return json({ ok: true }); }
      case "hooks_fix": { ownerOnly(); return json(await fixHooks(call)); }
      case "status": {
        const { data: all } = await admin.from("wa_sessions").select("session");
        const out: Record<string, unknown> = {};
        for (const x of all || []) out[x.session] = await syncStatus(call, x.session);
        return json({ ok: true, sessions: out });
      }
      case "qr": {
        ownerOnly(); const s = sess();
        const st = await syncStatus(call, s);
        if (st.status === "WORKING") return json({ ok: true, status: st.status, phone: st.phone });
        if (st.status !== "SCAN_QR_CODE") return json({ ok: true, status: st.status });
        const r = await call("GET", `/api/${s}/auth/qr?format=image`);
        const d = r.json?.data;
        if (!r.ok || !d) return json({ error: `QR belum sedia (${r.status}). Cuba lagi sebentar.` }, 502);
        return json({ ok: true, status: st.status, image: `data:${r.json.mimetype || "image/png"};base64,${d}` });
      }
      case "reply": { // balasan manual dari Inbox
        const s = sess(), chatId = String(b.chat_id || ""), text = String(b.text || "").trim().slice(0, 4000);
        if (!/^\d+@c\.us$/.test(chatId) || !text) return json({ error: "Mesej atau chat tidak sah." }, 400);
        const r = await sendText(call, s, chatId, text, uid, null);
        return r.ok ? json({ ok: true }) : json({ error: `WAHA ${r.status}: ${r.text}` }, 502);
      }
      case "sync": { // tarik sejarah chat secara berperingkat (UI ulang sehingga done=true). Tiada auto-reply, tiada hantaran.
        const s = sess(); const offset = Math.max(0, Number(b.offset) || 0), LIM = 20;
        const lr = await call("GET", `/api/${s}/chats?limit=${LIM}&offset=${offset}&sortBy=conversationTimestamp&sortOrder=desc`);
        if (!lr.ok || !Array.isArray(lr.json)) return json({ error: `WAHA ${lr.status}: ${lr.text}` }, 502);
        let chats = 0, msgs = 0;
        for (const ch of lr.json) {
          const chatId = String(ch?.id?._serialized || ch?.id || "");
          if (!/^\d+@c\.us$/.test(chatId)) continue;
          const rec: Record<string, unknown> = { session: s, chat_id: chatId, phone: "+" + phoneOf(chatId) };
          if (ch.name) rec.name = String(ch.name).slice(0, 80);
          await admin.from("wa_contacts").upsert(rec, { onConflict: "session,chat_id" });
          const mr = await call("GET", `/api/${s}/chats/${encodeURIComponent(chatId)}/messages?limit=30&downloadMedia=false`);
          const list: any[] = mr.ok && Array.isArray(mr.json) ? mr.json : [];
          const ids = list.map((m) => String(m.id?._serialized || m.id || "")).filter(Boolean);
          const { data: have } = ids.length ? await admin.from("wa_messages").select("waha_id").eq("session", s).in("waha_id", ids) : { data: [] };
          const haveSet = new Set((have || []).map((x: any) => x.waha_id));
          const rows = list.filter((m) => { const id = String(m.id?._serialized || m.id || ""); return id && !haveSet.has(id); }).map((m) => ({
            session: s, chat_id: chatId, direction: m.fromMe ? "out" : "in", body: String(m.body || "").slice(0, 4000),
            waha_id: String(m.id?._serialized || m.id), created_at: new Date((Number(m.timestamp) || Date.now() / 1000) * 1000).toISOString(),
          }));
          if (rows.length) { await admin.from("wa_messages").insert(rows); msgs += rows.length; }
          chats++;
        }
        return json({ ok: true, chats, msgs, next: offset + LIM, done: lr.json.length < LIM });
      }
      case "campaign_start": { // owner luluskan: ambil kontak layak (pernah mesej kedai) ikut tag/peringkat, mula
        ownerOnly();
        const id = String(b.campaign_id || ""); if (!UUID.test(id)) return json({ error: "Kempen tidak sah." }, 400);
        const { data: c } = await admin.from("wa_campaigns").select("*").eq("id", id).single();
        if (!c || c.status !== "draft") return json({ error: "Hanya kempen draf boleh dimulakan." }, 409);
        let q = admin.from("wa_contacts").select("id").eq("session", c.session).eq("opted_out", false).not("last_in_at", "is", null);
        if (c.tag) q = q.contains("tags", [c.tag]);
        if (c.stage) q = q.eq("stage", c.stage);
        const { data: cts } = await q.limit(1000);
        if (!cts?.length) return json({ error: "Tiada kontak layak (mesti pernah mesej kedai)." }, 409);
        await admin.from("wa_campaign_recipients").upsert(cts.map((x) => ({ campaign_id: id, contact_id: x.id })), { onConflict: "campaign_id,contact_id", ignoreDuplicates: true });
        await admin.from("wa_campaigns").update({ status: "running", approved_at: new Date().toISOString(), next_at: new Date(Date.now() + 60e3).toISOString() }).eq("id", id);
        return json({ ok: true, recipients: cts.length });
      }
      default: return json({ error: "Tindakan tidak dikenali." }, 400);
    }
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
