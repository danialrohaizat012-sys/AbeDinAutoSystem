// Abe Din Auto – Edge Function tiktok-wa-auto (V132)
// Dipanggil pg_cron setiap minit. Hantar PALING BANYAK satu mesej WAHA setiap panggilan:
//   1) 'link'     : pelanggan dah balas → hantar pautan www.abedinauto.my sekali sahaja (jika staff belum jawab)
//   2) 'first'    : lead Baharu yang belum pernah ada chat → mesej pertama (tanpa pautan) [mod new/both]
//   3) 'followup' : lead Dihubungi/Berminat, belum balas, susulan dah sampai masa → hantar ayat susulan (tanpa pautan)
// Keselamatan: header x-auto-token = hook_token. Had: hari & waktu yang owner tetapkan (MYT),
// had harian & jarak minimum dikongsi dengan hantaran WAHA manual, maksimum N susulan auto setiap lead.
// Jarak rawak auto_gap_min..auto_gap_max minit antara mesej (auto_next_at).
// Rehat berkala: selepas auto_batch_size mesej auto, rehat auto_rest_min minit (0 = tiada rehat).
// Sebelum susulan, sejarah chat disemak: jika pelanggan pernah mesej kedai, lead tidak diganggu.
// ?dry=1 → tunjuk apa yang akan dibuat tanpa menghantar.
import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

// V151: kegagalan disebabkan nombor (bukan WhatsApp / tidak sah) -> lead terus Tidak berminat, tiada rehat
const BAD_NO = /not on WhatsApp|no LID found/i;
// V152: dua nombor kedai (sama dengan tiktok-wa/senders.mjs). Jika auto_rotate ON, auto selang-seli antara kedua-dua.
const SENDERS: Record<string, string> = { default: "601156366925", tester: "601111022216" };
async function senderReady(base: string, H: Record<string, string>, session: string) {
  try {
    const r = await fetch(base + "/api/sessions/" + encodeURIComponent(session), { headers: H, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return false;
    const p = await r.json();
    const phone = String(p?.me?.id || "").match(/^(\d+)@(?:c\.us|s\.whatsapp\.net)$/)?.[1] || "";
    return p?.status === "WORKING" && phone === SENDERS[session] && p?.me?.reachoutTimelock?.isActive !== true;
  } catch (_) { return false; }
}
async function note(leadId: string, text: string, next: string | null, by: string) {
  await admin.from("tiktok_lead_followups").insert({ lead_id: leadId, note: text, next_followup_at: next, created_by: by });
}

Deno.serve(async (req) => {
  const token = req.headers.get("x-auto-token") || "";
  const { data: valid } = await admin.rpc("waha_hook_check", { p_token: token });
  if (valid !== true) return new Response("Forbidden", { status: 403 });
  const dry = new URL(req.url).searchParams.get("dry") === "1";

  const { data: cfg } = await admin.rpc("tiktok_auto_config");
  if (!cfg?.enabled || !cfg?.base_url) return json({ skip: "waha_off" });
  if (!cfg.auto_enabled && !dry) return json({ skip: "auto_off" });

  // Hari & waktu ditetapkan owner (MYT). Lalai: Sabtu–Khamis, 09:00–18:00
  const myt = new Date(Date.now() + 8 * 3600e3);
  const dow = myt.getUTCDay(), hm = myt.toISOString().slice(11, 16);
  const days: number[] = Array.isArray(cfg.auto_days) ? cfg.auto_days.map(Number) : [0, 1, 2, 3, 4, 6];
  const start = String(cfg.auto_start || "09:00"), end = String(cfg.auto_end || "18:00");
  if (!dry && (!days.includes(dow) || hm < start || hm >= end)) return json({ skip: "luar_waktu", dow, hm, start, end });

  // Had harian & jarak (kongsi dengan WAHA manual) + jitter rawak supaya tak nampak robotik
  const dayStart = new Date(myt.toISOString().slice(0, 10) + "T00:00:00+08:00").toISOString();
  const [{ count: today }, { data: last }] = await Promise.all([
    admin.from("tiktok_wa_sends").select("id", { count: "exact", head: true }).eq("channel", "waha").eq("status", "sent").gte("created_at", dayStart),
    admin.from("tiktok_wa_sends").select("created_at").eq("channel", "waha").eq("status", "sent").order("created_at", { ascending: false }).limit(1),
  ]);
  if ((today || 0) >= cfg.daily_limit) return json({ skip: "had_harian", today });
  const since = last?.[0] ? (Date.now() - new Date(last[0].created_at).getTime()) / 1000 : 1e9;
  const needGap = cfg.min_gap_sec;
  if (!dry && since < needGap) return json({ skip: "jarak", since: Math.round(since), needGap });
  // Jarak rawak (V143): masa hantar seterusnya dipilih rawak antara auto_gap_min..auto_gap_max minit selepas setiap hantaran
  if (!dry && cfg.auto_next_at && new Date(cfg.auto_next_at).getTime() > Date.now()) return json({ skip: "tunggu_giliran", seterusnya: cfg.auto_next_at });

  // Jika hantaran auto gagal dalam 30 minit lepas (cth. WAHA mati), berehat dulu
  const { data: lastFail } = await admin.from("tiktok_wa_sends").select("created_at").eq("auto", true).eq("status", "failed").not("error", "ilike", "%not on WhatsApp%").not("error", "ilike", "%no LID found%").gte("created_at", new Date(Date.now() - 30 * 60e3).toISOString()).limit(1);
  if (!dry && lastFail?.length) return json({ skip: "rehat_selepas_gagal" });

  // Rehat berkala (V142): selepas N mesej auto berturut-turut, rehat M minit (owner tetapkan di dashboard)
  const { data: restUntil } = await admin.rpc("tiktok_auto_rest_until");
  if (!dry && restUntil && new Date(restUntil).getTime() > Date.now()) return json({ skip: "rehat", hingga: restUntil, batch: cfg.auto_batch_size, rehat_min: cfg.auto_rest_min });

  const H: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (cfg.api_key) H["X-Api-Key"] = cfg.api_key;
  const base = String(cfg.base_url).replace(/\/$/, "");
  const owner = cfg.owner_id as string;
  // Pilih nombor penghantar: satu nombor (session asal) atau selang-seli dua nombor
  let session = String(cfg.session || "default");
  let histSessions = [session];
  if (cfg.auto_rotate) {
    const { data: lastS } = await admin.from("tiktok_wa_sends").select("sender_session").eq("auto", true).eq("status", "sent").not("sender_session", "is", null).order("created_at", { ascending: false }).limit(1);
    const order = Object.keys(SENDERS), prev = lastS?.[0]?.sender_session;
    const want = order.find((x) => x !== prev) || order[0];
    const ready: string[] = [];
    for (const x of [want, ...order.filter((y) => y !== want)]) if (await senderReady(base, H, x)) ready.push(x);
    if (!ready.length) return json({ skip: "tiada_nombor_sedia" });
    session = ready[0];
    histSessions = ready; // semak sejarah chat pada setiap nombor yang hidup supaya pelanggan tak dapat mesej dua kali
  }
  const skipped: string[] = [];
  let job: any = null, tplKind = "followup";
  // Cuba sehingga 5 lead dalam satu pusingan; lead yang dilangkau tidak membazir giliran
  for (let attempt = 0; attempt < 5 && !job; attempt++) {
    const { data: jobs } = await admin.rpc("tiktok_auto_next", { p_max_followups: cfg.auto_max_followups, p_link: cfg.auto_link_enabled, p_mode: cfg.auto_mode || "both" });
    const cand = jobs?.[0];
    if (!cand) break;
    if (dry && attempt > 0) break;
    const chatId = String(cand.phone).slice(1) + "@c.us";
    let msgs: any[] = [], fetchOk = true;
    for (const hs of histSessions) {
      try {
        const r = await fetch(`${base}/api/${encodeURIComponent(hs)}/chats/${encodeURIComponent(chatId)}/messages?limit=20&downloadMedia=false`, { headers: H, signal: AbortSignal.timeout(20000) });
        if (r.ok) { const m = await r.json(); if (Array.isArray(m)) msgs.push(...m); } else fetchOk = false;
      } catch (_) { fetchOk = false; /* teruskan dengan berhati-hati */ }
    }
    msgs = msgs.sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
    if (cand.job === "followup") {
      if (msgs.find((m) => m.fromMe === false)) {
        if (!dry) await note(cand.lead_id, "Auto susulan dibatalkan: pelanggan pernah mesej kedai di WhatsApp. Sila semak chat.", null, owner);
        skipped.push("pelanggan_pernah_mesej"); if (dry) return json({ done: "skip_pelanggan_pernah_mesej", lead: cand.lead_id, dry }); continue;
      }
      if (msgs.find((m) => m.fromMe === true && Date.now() / 1000 - Number(m.timestamp || 0) < 44 * 3600)) {
        if (!dry) await note(cand.lead_id, "Auto susulan ditangguh: staff baru mesej pelanggan ini.", new Date(Date.now() + 2 * 86400e3).toISOString(), owner);
        skipped.push("staff_baru_mesej"); if (dry) return json({ done: "tangguh_staff_baru_mesej", lead: cand.lead_id, dry }); continue;
      }
      tplKind = "followup";
    } else if (cand.job === "first") {
      // Mesej pertama hanya jika belum ada sebarang chat dengan nombor ini (jika semakan gagal, jangan hantar)
      if (!fetchOk) { skipped.push("semak_chat_gagal"); break; }
      if (msgs.length) {
        if (!dry) {
          await note(cand.lead_id, "Auto mesej pertama dilangkau: sudah ada chat WhatsApp dengan nombor ini. Sila semak chat.", null, owner);
          await admin.from("tiktok_leads").update({ status: "contacted" }).eq("id", cand.lead_id).eq("status", "new");
        }
        skipped.push("sudah_ada_chat"); if (dry) return json({ done: "skip_sudah_ada_chat", lead: cand.lead_id, dry }); continue;
      }
      tplKind = "first";
    } else {
      if (msgs.length && msgs[0].fromMe === true) {
        if (!dry) await admin.from("tiktok_leads").update({ link_sent_at: new Date().toISOString() }).eq("id", cand.lead_id);
        skipped.push("staff_dah_jawab"); if (dry) return json({ done: "skip_staff_dah_jawab", lead: cand.lead_id, dry }); continue;
      }
      tplKind = "link";
    }
    job = cand;
  }
  if (!job) return json({ skip: skipped.length ? "semua_dilangkau" : "tiada_kerja", skipped });
  const chatId = String(job.phone).slice(1) + "@c.us";

  const { data: tpls } = await admin.from("tiktok_wa_templates").select("id,body").eq("active", true).eq("kind", tplKind);
  if (!tpls?.length) return json({ skip: "tiada_ayat_" + tplKind });
  const tpl = tpls[Math.floor(Math.random() * tpls.length)];
  const text = fill(tpl.body, job.name);
  if (dry) return json({ dry: true, job: job.job, lead: job.lead_id, name: job.name, text, skipped });
  // Tuntut giliran secara atomik (elak dua panggilan serentak) + tetapkan masa rawak seterusnya
  const { data: nextAt } = await admin.rpc("tiktok_auto_claim");
  if (!nextAt) return json({ skip: "giliran_diambil" });

  let ok = false, err = "";
  try {
    const post = (path: string, payload: unknown) => fetch(base + path, { method: "POST", headers: H, body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });
    if (job.job === "link") await post("/api/sendSeen", { session, chatId }).catch(() => null);
    await post("/api/startTyping", { session, chatId }).catch(() => null);
    await sleep(Math.min(7000, 2000 + text.length * 30 + Math.random() * 2000));
    await post("/api/stopTyping", { session, chatId }).catch(() => null);
    const r = await post("/api/sendText", { session, chatId, text });
    ok = r.ok;
    if (!ok) err = `WAHA ${r.status}: ${(await r.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 160)}`;
  } catch (e) {
    err = "Tidak dapat sambung ke WAHA: " + String((e as Error)?.message || e).slice(0, 200);
  }
  await admin.from("tiktok_wa_sends").insert({ lead_id: job.lead_id, template_id: tpl.id, channel: "waha", status: ok ? "sent" : "failed", error: err || null, sent_by: owner, kind: tplKind, auto: true, sender_session: session });
  if (ok && job.job === "link") await admin.from("tiktok_leads").update({ link_sent_at: new Date().toISOString() }).eq("id", job.lead_id);
  if (ok && job.job === "first") await admin.from("tiktok_leads").update({ status: "contacted" }).eq("id", job.lead_id).eq("status", "new");
  if (!ok && BAD_NO.test(err)) {
    await admin.from("tiktok_leads").update({ status: "not_interested" }).eq("id", job.lead_id);
    await note(job.lead_id, "Auto: gagal hantar WhatsApp (nombor tiada WhatsApp / tidak sah). Status ditukar ke Tidak berminat.", null, owner);
    await admin.rpc("tiktok_auto_release"); // terus cuba nombor seterusnya pada minit berikut
    return json({ ok, job: job.job, lead: job.lead_id, skipped, err, tindakan: "tidak_berminat_dan_langkau" });
  }
  return json({ ok, job: job.job, lead: job.lead_id, session, skipped, err: err || undefined });
});
