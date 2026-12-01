// Abe Din Auto – Edge Function tiktok-wa (V132)
//  - action "generate": owner jana ayat WhatsApp rawak (AI) untuk lead TikTok (kind: first / followup), setiap ayat ada {nama}
//    V132: TIADA pautan dalam ayat (pautan hanya dihantar selepas pelanggan membalas, elak ban)
//  - action "send"    : owner sahaja hantar satu mesej kepada lead melalui WAHA
//    Had: WAHA mesti aktif, had harian, jarak minimum antara mesej, sekali sehari setiap lead.
// Kunci AI: app_private.ai_config (sama seperti agent-promo-ai). Kunci WAHA: app_private.waha_config.
import { createClient } from "npm:@supabase/supabase-js@2";
import { SENDERS, inspectSender, selectSender } from "./senders.mjs";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STYLES = [
  "mula dengan salam (Assalamualaikum)", "mula dengan ucap terima kasih kerana isi borang", "mesra dan ringkas",
  "santai macam kawan bersembang", "fokus tanya bajet bulanan", "fokus tanya model kereta yang dicari",
  "tanya kereta untuk kegunaan apa (kerja, keluarga, harian)", "tawar bantu cari kereta ikut bajet",
  "tanya bila masa sesuai untuk berbual", "sebut King Axia secara bersahaja",
];
const pick = <T,>(a: T[], n: number) => [...a].sort(() => Math.random() - 0.5).slice(0, n);

const RULES_STYLE = `Gaya:
- Bahasa Melayu Malaysia SANTAI dan mesra, macam staff kedai bersembang di WhatsApp. Jangan terlalu formal atau kaku; boleh guna perkataan harian Malaysia seperti "nak", "tak", "je", "boleh", "jom", "ye". Tetap sopan. TIADA loghat atau dialek negeri.
- Pendek: 2–4 ayat, maksimum 350 aksara.
- WAJIB ada penanda {nama} tepat sekali (sistem gantikan dengan nama pelanggan).
- Setiap ayat ada 1–3 emoji yang menarik dan sesuai dengan maksud ayat (contoh: 👋 😊 🙏 🚗 🚘 ✨ 🔥 💰 📲 👍 🤝), letak di tempat yang semula jadi. Jangan berlebihan dan jangan ulang emoji yang sama dalam satu ayat.
- Setiap ayat MESTI berbeza: pembuka, susunan, perkataan dan soalan penutup lain-lain. Jangan ulang frasa yang sama.
- Akhiri dengan soalan supaya pelanggan mudah membalas.
Larangan:
- JANGAN letak sebarang pautan/URL/laman web (termasuk abedinauto.my). JANGAN letak nombor telefon atau hashtag.
- JANGAN reka harga, diskaun, promosi, jaminan kelulusan atau janji yang tidak diberi.
- JANGAN guna huruf besar semua atau nada jualan desakan.
- JANGAN campur perkataan Bahasa Inggeris (contoh salah: "through", "interested", "form").
- JANGAN guna Bahasa Indonesia langsung. Contoh perkataan DILARANG: nggak, gak, banget, aja, gimana, udah, dong, sih, kok, mobil, lho, deh, kayak, pengen, mau, tuh, bapak/ibu (sebagai sapaan), silakan. Guna perkataan Malaysia: tak, sangat, je, macam mana, dah, kereta, nak.`;
const RULES_FIRST = `Konteks: Pelanggan ini SENDIRI mengisi borang minat di TikTok Abe Din Auto (kedai kereta terpakai di Kubang Kerian, Kota Bharu, Kelantan; dikenali sebagai "King Axia"). Ini mesej WhatsApp PERTAMA daripada staff Abe Din Auto untuk menyusul.
Setiap ayat WAJIB ada:
- Salam (contoh: "Assalamualaikum") ATAU ucapan terima kasih kerana isi borang di TikTok.
- Perkenalkan diri dari Abe Din Auto, Kubang Kerian.
- Soalan susulan tentang keperluan pelanggan, contohnya: kereta apa yang dicari, bajet bulanan, bayaran pendahuluan, untuk kegunaan apa, atau bila sesuai berbual. Pilih 1–2 soalan sahaja.
`;
const RULES_FOLLOW = `Konteks: Pelanggan ini pernah isi borang minat di TikTok Abe Din Auto (kedai kereta terpakai di Kubang Kerian, Kota Bharu, Kelantan; dikenali sebagai "King Axia"). Staff SUDAH hantar mesej pertama sebelum ini, tetapi pelanggan belum balas atau belum buat keputusan. Ini mesej SUSULAN.
Setiap ayat WAJIB ada:
- Sapaan mesra dengan nama (contoh: "Hai", "Assalamualaikum").
- Ingatkan secara ringkas ini dari Abe Din Auto, Kubang Kerian.
- Tanya sama ada masih cari kereta, ATAU tawar bantuan (contoh: cari kereta ikut bajet bulanan, semak kelayakan pinjaman, susun masa datang tengok kereta).
- Jangan ulang ayat mesej pertama. Jangan nada mendesak, merayu atau tegur kerana pelanggan tak balas. Beri ruang, contohnya "kalau dah jumpa pun takpe".
`;
const rulesFor = (kind: string) => (kind === "followup" ? RULES_FOLLOW : RULES_FIRST) + RULES_STYLE;

// V132: tiada pautan dalam mesej pertama/susulan. Pautan dihantar oleh tiktok-wa-auto selepas pelanggan membalas.
const linkPlan = (_count: number) => "Pautan: JANGAN letak sebarang pautan atau nama laman web dalam mana-mana ayat.";
const INDO = /\b(nggak|ngga|gak|enggak|banget|aja|gimana|udah|dong|sih|kok|mobil|lho|deh|kayak|pengen|mau|tuh|silakan)\b/i;

async function aiConfig() {
  let key = Deno.env.get("ANTHROPIC_API_KEY") || "", model = Deno.env.get("ANTHROPIC_MODEL") || "";
  if (!key || !model) {
    const { data: cfg } = await admin.rpc("ai_config_get");
    key ||= cfg?.key || ""; model ||= cfg?.model || "claude-haiku-4-5";
  }
  return { key, model };
}

async function askClaude(key: string, model: string, prompt: string, count: number): Promise<string[]> {
  const tool = {
    name: "ayat_whatsapp",
    description: "Pulangkan ayat WhatsApp yang dijana.",
    input_schema: { type: "object", properties: { ayat: { type: "array", items: { type: "string" }, minItems: count, maxItems: count } }, required: ["ayat"] },
  };
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 4000, temperature: 1, tools: [tool], tool_choice: { type: "tool", name: "ayat_whatsapp" }, messages: [{ role: "user", content: prompt }] }),
  });
  const out = await r.json();
  if (!r.ok) throw new Error("AI gagal: " + (out?.error?.message || r.status));
  const t = (out.content || []).find((c: any) => c.type === "tool_use");
  return (Array.isArray(t?.input?.ayat) ? t.input.ayat : []).map((x: unknown) => String(x || "").trim());
}

function cleanTemplate(s: string): string | null {
  const t = s.replace(/#\w+/g, "").replace(/\{\s*nama\s*\}/gi, "{nama}").trim();
  if ((t.match(/\{nama\}/g) || []).length !== 1) return null;
  if (/\d{7,}/.test(t.replace(/\s|-/g, ""))) return null; // nombor telefon
  if (t.length < 10 || t.length > 450) return null;
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|my|ly|net|org|co|link|me)\b/i.test(t)) return null; // sebarang pautan
  if (INDO.test(t) || /\b(through|interested|form|car|thanks|thank you)\b/i.test(t)) return null; // Indonesia / Inggeris
  return t;
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z{}]/g, "");

function firstName(name: string) {
  const n = String(name || "").replace(/\s+/g, " ").trim();
  const parts = n.split(" ");
  const skip = /^(mohd|muhd|muhammad|mohamad|mohammad|md|nur|nurul|siti|ahmad|abdul|wan|nik|che|tengku|ku|haji|hj)$/i;
  let i = 0;
  while (i < parts.length - 1 && skip.test(parts[i]) && i < 2) i++;
  const f = parts[i] || n;
  return f.length > 25 ? f.slice(0, 25) : f;
}
const fill = (tpl: string, name: string) => tpl.replace("{nama}", firstName(name) || "tuan/puan");

async function readSenders(cfg: { base_url: string; api_key?: string }) {
  const base = String(cfg.base_url || '').replace(/\/+$/, '');
  const headers: Record<string, string> = { accept: "application/json" };
  if (cfg.api_key) headers["X-Api-Key"] = cfg.api_key;
  return await Promise.all(Object.keys(SENDERS).map(async session => {
    try {
      const r = await fetch(base + "/api/sessions/" + encodeURIComponent(session), { headers, redirect: "error", signal: AbortSignal.timeout(10000) });
      if (!r.ok) return inspectSender(session, null);
      return inspectSender(session, await r.json());
    } catch { return inspectSender(session, null); }
  }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user?.id) return json({ error: "Sila log masuk semula." }, 401);
    const uid = u.user.id;
    const { data: prof } = await admin.from("profiles").select("role,enabled").eq("id", uid).maybeSingle();
    const role = prof?.enabled === true ? String(prof.role) : "";
    if (!["owner", "sales_advisor"].includes(role)) return json({ error: "Akses tidak dibenarkan." }, 403);
    const body = await req.json().catch(() => ({}));

    // ---------- Jana ayat AI ----------
    if (body.action === "generate") {
      if (role !== "owner") return json({ error: "Hanya owner boleh jana ayat." }, 403);
      const want = Math.min(Math.max(Number(body.count) || 50, 10), 60);
      const kind = body.kind === "followup" ? "followup" : "first";
      const { key, model } = await aiConfig();
      if (!key) return json({ error: "AI belum disambung. Masukkan kunci API dalam Perbelanjaan → Tetapan AI." }, 503);
      const batches = Math.ceil(want / 25), per = Math.ceil(want / batches) + 4; // lebih sikit, ada yang ditapis
      const results = await Promise.all(Array.from({ length: batches }, (_, b) => {
        const styles = pick(STYLES, 5);
        const prompt = `Tulis ${per} ayat WhatsApp berbeza untuk ${kind === "followup" ? "mesej SUSULAN kepada lead TikTok yang sudah dihubungi" : "mesej PERTAMA kepada lead TikTok"}.\nCampurkan gaya ini: ${styles.join("; ")}.\n${rulesFor(kind)}\n${linkPlan(per)}\nKod rawak (variasi): ${crypto.randomUUID().slice(0, 8)}-${b}`;
        return askClaude(key, model, prompt, per).catch(() => [] as string[]);
      }));
      const seen = new Set<string>(), list: string[] = [];
      for (const s of results.flat()) {
        const t = cleanTemplate(s); if (!t) continue;
        const k = norm(t); if (seen.has(k)) continue;
        seen.add(k); list.push(t);
        if (list.length >= want) break;
      }
      if (list.length < 10) return json({ error: "AI tidak memulangkan ayat yang cukup. Cuba lagi." }, 502);
      if (body.replace !== false) await admin.from("tiktok_wa_templates").update({ active: false }).eq("active", true).eq("kind", kind);
      const { error } = await admin.from("tiktok_wa_templates").insert(list.map((b) => ({ body: b, created_by: uid, kind })));
      if (error) throw error;
      return json({ ok: true, count: list.length, kind });
    }

    // Read-only diagnostics; available even when delivery is disabled.
    if (body.action === "sender_status") {
      if (role !== "owner") return json({ error: "Hanya owner boleh menyemak penghantar." }, 403);
      const { data: cfg, error } = await admin.rpc("waha_config_get");
      if (error || !cfg?.base_url) return json({ error: "Tetapan WAHA tidak tersedia." }, 503);
      return json({ ok: true, enabled: cfg.enabled === true, senders: await readSenders(cfg) });
    }

    // ---------- Hantar melalui WAHA ----------
    if (body.action === "send") {
      if (role !== "owner") return json({ error: "Hanya owner boleh hantar melalui WAHA. Sales advisor guna butang WhatsApp." }, 403);
      if (body.consent_confirmed !== true || typeof body.sender_session !== "string" || !Object.hasOwn(SENDERS, body.sender_session)) return json({ error: "Pilih nombor penghantar dan sahkan persetujuan pelanggan." }, 400);
      const session = body.sender_session;
      const leadId = String(body.lead_id || ""), tplId = String(body.template_id || "");
      if (!UUID.test(leadId)) return json({ error: "Lead tidak sah." }, 400);
      const { data: cfg } = await admin.rpc("waha_config_get");
      if (!cfg?.enabled || !cfg?.base_url) return json({ error: "WAHA belum diaktifkan. Owner perlu isi Tetapan WAHA." }, 503);

      const { data: lead } = await admin.from("tiktok_leads").select("id,name,phone,status,assigned_to").eq("id", leadId).maybeSingle();
      if (!lead) return json({ error: "Lead tidak dijumpai." }, 404);
      if (role !== "owner" && lead.assigned_to !== uid) return json({ error: "Lead ini bukan milik anda." }, 403);
      if (!/^\+601\d{8,9}$/.test(lead.phone)) return json({ error: "Nombor telefon lead tidak sah." }, 400);
      if (["closed", "not_interested", "unreachable"].includes(lead.status)) return json({ error: "Lead ini sudah Selesai / Tidak berminat / Tak dapat dihubungi." }, 409);

      const now = Date.now();
      const dayStart = new Date(new Date(now + 8 * 3600e3).toISOString().slice(0, 10) + "T00:00:00+08:00").toISOString();
      const [{ count: today, error: countError }, { data: last, error: lastError }, { data: leadSent, error: leadError }] = await Promise.all([
        admin.from("tiktok_wa_sends").select("id", { count: "exact", head: true }).eq("channel", "waha").eq("status", "sent").gte("created_at", dayStart),
        admin.from("tiktok_wa_sends").select("created_at").eq("channel", "waha").eq("status", "sent").order("created_at", { ascending: false }).limit(1),
        admin.from("tiktok_wa_sends").select("id").eq("channel", "waha").eq("status", "sent").eq("lead_id", leadId).gte("created_at", new Date(now - 24 * 3600e3).toISOString()).limit(1),
      ]);
      if (countError || lastError || leadError) return json({ error: "Semakan had penghantaran gagal. Tiada mesej dihantar." }, 503);
      if ((today || 0) >= cfg.daily_limit) return json({ error: `Had ${cfg.daily_limit} mesej WAHA sehari dicapai. Sambung esok.`, code: "daily_limit" }, 429);
      if (leadSent?.length) return json({ error: "Lead ini sudah dihantar mesej WAHA dalam 24 jam lepas.", code: "lead_recent" }, 409);
      const gapLeft = last?.[0] ? cfg.min_gap_sec * 1000 - (now - new Date(last[0].created_at).getTime()) : 0;
      if (gapLeft > 0) return json({ error: `Tunggu ${Math.ceil(gapLeft / 1000)} saat lagi sebelum mesej seterusnya.`, code: "gap", wait: Math.ceil(gapLeft / 1000) }, 429);

      // Lead yang pernah dihubungi guna ayat susulan; jika tiada, guna ayat mesej pertama
      const { count: prior } = await admin.from("tiktok_wa_sends").select("id", { count: "exact", head: true }).eq("lead_id", leadId).in("status", ["opened", "sent"]);
      const wantKind = (prior || 0) > 0 || lead.status !== "new" ? "followup" : "first";
      let tpls: { id: string; body: string }[] | null = null;
      if (UUID.test(tplId)) ({ data: tpls } = await admin.from("tiktok_wa_templates").select("id,body").eq("active", true).eq("id", tplId));
      else {
        ({ data: tpls } = await admin.from("tiktok_wa_templates").select("id,body").eq("active", true).eq("kind", wantKind));
        if (!tpls?.length) ({ data: tpls } = await admin.from("tiktok_wa_templates").select("id,body").eq("active", true).in("kind", ["first", "followup"]));
      }
      if (!tpls?.length) return json({ error: "Tiada ayat aktif. Owner perlu jana ayat dahulu." }, 409);
      const tpl = tpls[Math.floor(Math.random() * tpls.length)];
      const text = fill(tpl.body, lead.name);
      const chatId = lead.phone.slice(1) + "@c.us";
      const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json", "user-agent": "AbeDinAuto-TikTokLead/1" };
      if (cfg.api_key) headers["X-Api-Key"] = cfg.api_key;
      const call = (path: string, payload: unknown) =>
        fetch(cfg.base_url + path, { method: "POST", headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });

      const statuses = await readSenders(cfg);
      if (!selectSender(session, statuses, body.consent_confirmed)) return json({ error: "Penghantar tidak tersedia, nombor tidak sepadan atau terdapat sekatan WhatsApp. Jangan tukar nombor untuk memintas sekatan." }, 409);
      let ok = false, err = "";
      try {
        const r = await call("/api/sendText", { session, chatId, text });
        ok = r.ok;
        if (!ok) {
          const raw = (await r.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
          const hint = r.status === 401 || r.status === 403 ? " Semak kunci API WAHA."
            : r.status === 404 ? " Semak URL WAHA dan nama session."
            : r.status === 405 ? " URL WAHA salah — guna URL server WAHA anda sendiri, bukan laman lain."
            : r.status >= 500 ? " Server WAHA atau session ada masalah (pastikan session WORKING)." : "";
          err = `WAHA ${r.status}: ${raw}.${hint}`;
        }
      } catch (e) {
        err = "Tidak dapat sambung ke WAHA: " + String((e as Error)?.message || e).slice(0, 200);
      }
      await admin.from("tiktok_wa_sends").insert({ lead_id: leadId, template_id: tpl.id, channel: "waha", status: ok ? "sent" : "failed", error: err || null, sent_by: uid, kind: wantKind, sender_session: session, consent_confirmed: true });
      if (!ok) return json({ error: err }, 502);
      if (lead.status === "new") await admin.from("tiktok_leads").update({ status: "contacted" }).eq("id", leadId);
      return json({ ok: true, text, sender_session: session, sent_today: (today || 0) + 1, daily_limit: cfg.daily_limit, min_gap_sec: cfg.min_gap_sec });
    }

    return json({ error: "Tindakan tidak dikenali." }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
