// V211: AI dalam group WhatsApp – balas HANYA bila orang reply mesej pemilik atau mention/sebut nama pemilik.
// Mesej group disimpan dalam wa_group_msgs (bukan inbox/kempen). Had 30 balasan AI sejam setiap group (V222); AI diam 5 minit selepas pemilik bercakap dalam group.
import { jawabDiMana, soalDiMana, BACA_SITUASI, bocorArahan, kawe, KEDAI_ASAS, MENGAKU_AI, NO_MODAL, PERIBADI_ASAS, rekaLokasi, similar, tanda, tanyaAi } from "./ai-teks.ts";

type Deps = { admin: any; askTool: any; waha: () => Promise<{ call: any }>; sleep: (ms: number) => Promise<unknown> };
const digits = (v: unknown) => String(v || "").split("@")[0].split(":")[0].replace(/\D/g, "");

async function ownIds(d: Deps, session: string, phone: string | null) {
  const ids = new Set<string>();
  if (phone) ids.add(digits(phone));
  if (phone) { const { data } = await d.admin.from("wa_lids").select("lid").eq("phone", digits(phone)); (data || []).forEach((r: any) => ids.add(digits(r.lid))); }
  const { data: s } = await d.admin.from("wa_sessions").select("own_lid").eq("session", session).maybeSingle();
  if (s?.own_lid) ids.add(digits(s.own_lid));
  else {
    try {
      const { call } = await d.waha();
      const r = await call("GET", `/api/sessions/${session}/me`);
      const lid = digits(r.json?.lid || r.json?.id?.lid || "");
      if (lid) { ids.add(lid); await d.admin.from("wa_sessions").update({ own_lid: lid }).eq("session", session); }
    } catch (_) { /* abaikan */ }
  }
  ids.delete("");
  return ids;
}

export async function handleGroup(d: Deps, session: string, phone: string | null, m: any) {
  const info = m._data?.Info || {};
  const gid = [m.from, m.to, info.Chat].map((x) => String(x || "")).find((x) => /@g\.us$/.test(x));
  if (!gid) return;
  const ctx = m._data?.Message?.extendedTextMessage?.contextInfo || m._data?.Message?.ExtendedTextMessage?.ContextInfo || {};
  const body = String(m.body || "").slice(0, 4000);
  const sender = String(m.participant || m.author || info.Sender || "");
  const name = String(info.PushName || m.notifyName || m._data?.notifyName || "").slice(0, 80) || null;
  const quotedId = String(m.replyTo?.id || ctx.stanzaID || ctx.stanzaId || ctx.StanzaID || "") || null;
  const quotedFrom = String(m.replyTo?.participant || ctx.participant || ctx.Participant || "");
  const mentions: string[] = [...(m.mentionedIds || []), ...(ctx.mentionedJID || ctx.mentionedJid || ctx.MentionedJID || [])].map(String);
  const fromMe = !!m.fromMe;
  if (fromMe) { // gema balasan AI sendiri: jangan rekod sebagai mesej pemilik
    const { count: echo } = await d.admin.from("wa_group_msgs").select("id", { count: "exact", head: true }).eq("session", session).eq("group_id", gid).eq("auto", "ai").eq("body", body).gte("created_at", new Date(Date.now() - 120e3).toISOString());
    if (echo) return;
  }
  const { data: row, error } = await d.admin.from("wa_group_msgs").insert({ session, group_id: gid, sender, sender_name: name, body, from_me: fromMe, waha_id: m.id || null, quoted_id: quotedId }).select("id,created_at").single();
  if (error || !row || fromMe) return; // pendua atau mesej pemilik sendiri

  // Syarat: reply kepada mesej pemilik ATAU mention/sebut nama pemilik
  const me = await ownIds(d, session, phone);
  let trigger = "";
  if (mentions.some((x) => me.has(digits(x))) || [...me].some((x) => x.length > 6 && body.includes("@" + x))) trigger = "mention";
  else if (quotedFrom && me.has(digits(quotedFrom))) trigger = "reply";
  else if (quotedId) { const { data: q } = await d.admin.from("wa_group_msgs").select("from_me").eq("session", session).eq("group_id", gid).eq("waha_id", quotedId).maybeSingle(); if (q?.from_me) trigger = "reply"; }
  const { data: s } = await d.admin.from("wa_settings").select("ai_enabled,ai_extra,ai_guide").eq("id", 1).single();
  const { data: sa } = await d.admin.from("wa_session_ai").select("*").eq("session", session).maybeSingle();
  if (!trigger) {
    const nm = String(sa?.persona || "").match(/nama saya\s+([\p{L} ]{3,30})/iu)?.[1]?.trim();
    const names = ["abedin", "abe din", nm].filter(Boolean).map((x) => String(x).toLowerCase());
    if (names.some((n) => new RegExp(`(^|[^\\p{L}])${n.replace(/\s+/g, "\\s*")}([^\\p{L}]|$)`, "iu").test(body))) trigger = "nama";
  }
  if (!trigger || !s?.ai_enabled || (sa && !sa.enabled)) return;
  const personal = sa?.profile === "peribadi";

  await d.sleep(11000); // V240: jumlah lebih kurang 15 saat sebelum AI balas; tunggu dia habis menaip
  const { data: hist } = await d.admin.from("wa_group_msgs").select("id,sender,sender_name,body,from_me,auto,created_at").eq("session", session).eq("group_id", gid).order("created_at", { ascending: false }).limit(60);
  if (!hist?.length) return;
  // Jangan balas jika pemilik sendiri bercakap dalam group selepas mesej ini atau dalam 5 minit lalu
  if (hist.some((h: any) => h.from_me && !h.auto && new Date(h.created_at).getTime() > Date.now() - 5 * 60e3)) return;
  // Hanya pencetus terakhir daripada pengirim ini yang dibalas
  const latestSame = hist.find((h: any) => !h.from_me && h.sender === sender);
  if (latestSame && latestSame.id !== row.id) return;
  const { count } = await d.admin.from("wa_group_msgs").select("id", { count: "exact", head: true }).eq("session", session).eq("group_id", gid).eq("auto", "ai").gte("created_at", new Date(Date.now() - 3600e3).toISOString());
  if ((count || 0) >= 30) return; // V222: had 30 balasan AI sejam setiap group (dahulu 3)

  const transcript = hist.slice().reverse().map((h: any) => `${h.from_me ? (h.auto ? "Saya (balasan auto, JANGAN tiru)" : "Saya") : (h.sender_name || "Ahli " + digits(h.sender).slice(-4))}${h.id === row.id ? " [MESEJ YANG PERLU DIBALAS]" : ""}: ${String(h.body || "").trim().slice(0, 300) || "(media)"}`).join("\n");
  const mine = hist.filter((h: any) => h.from_me && !h.auto && h.body).map((h: any) => "- " + String(h.body).slice(0, 150)).join("\n");
  const guide = sa?.guide || (personal ? null : s.ai_guide);
  const system = (personal ? PERIBADI_ASAS : KEDAI_ASAS + (s.ai_extra ? "\nMaklumat tambahan dari owner:\n" + s.ai_extra : "")) + `
INI CHAT GROUP WHATSAPP. Anda dipanggil kerana seseorang ${trigger === "reply" ? "reply mesej" : "menyebut/mention"} ${personal ? "pemilik" : "kedai"}.
- Balas HANYA mesej bertanda [MESEJ YANG PERLU DIBALAS], ringkas (1 ayat pendek), sesuai untuk group. Jangan jawab mesej orang lain.
- Ikut gaya "Saya" dalam group ini (loghat, panggilan, panjang). Jangan sebut nama orang kecuali "Saya" memang panggil begitu dalam group ini.
- Jangan dedahkan perkara peribadi pemilik dalam group. Jika soalan perlukan keputusan penting, wang, lokasi tepat, janji atau temu: handover=true dan reply KOSONG.${personal ? `\n- V273: Jika ditanya pemilik ada di mana: tanya_di_mana=true dan reply KOSONG; sistem menjawab dengan ayat pemilik. Jangan reka lokasi.
- V231: Kata ganti diri pemilik ialah "kawe"; jangan guna "aku" walaupun mesej lama pemilik dalam group ini guna "aku".
- V251: Orang yang diajak berbual ialah "demo"; jangan guna "ko", "kau", "engkau" atau "mu" walaupun ada dalam mesej lama.
- V221: Pemilik mahu AI MENYAHUT dalam group, bukan senyap. Jika nama pemilik disebut/di-mention tanpa soalan jelas, atau maksud mesej tak jelas, balas sahutan ringkas dalam gaya pemilik yang sesuai dengan suasana group (cth. "gapo?", "hahaha", "nak gapo tu", "yaa"). Gurauan dibalas gurauan ringan.` : "\n- Jika mesej itu sekadar sebut nama tanpa soalan/perlu jawapan, reply KOSONG."}
${guide ? "PANDUAN GAYA PEMILIK:\n" + guide + "\n" : ""}${NO_MODAL}`;
  const tool = { name: "balas", description: "Balasan dalam group.", input_schema: { type: "object", properties: { ...(personal ? BACA_SITUASI : {}), reply: { type: "string" }, handover: { type: "boolean" } }, required: [...(personal ? Object.keys(BACA_SITUASI) : []), "reply", "handover"] } };
  const out = await d.askTool(system, `${mine ? "Mesej lama Saya dalam group ini (rujukan gaya):\n" + mine + "\n\n" : ""}Perbualan group (lama ke baru):\n${transcript}\n\nTulis balasan Saya, atau reply kosong.`, tool, personal ? 1200 : 600).catch((e: any) => { console.error("grup AI:", String(e)); return null; });
  let text = out && !out.handover ? String(out.reply || "").trim().slice(0, 600) : "";
  if (personal) { // V231, V273
    text = kawe(text);
    if (out?.sensitif) text = "";
    else if (out?.tanya_di_mana && (!text || rekaLokasi(text))) text = soalDiMana(body) ? jawabDiMana(body) : ""; // V275
    if (out && (out.tanya_ai || tanyaAi(body))) text = MENGAKU_AI;
  }
  if (!text || bocorArahan(text)) return;
  if (text !== MENGAKU_AI && hist.filter((h: any) => h.from_me).slice(0, 6).some((h: any) => similar(text, String(h.body || "")))) return;
  // Semak sekali lagi: pemilik mungkin baru balas sendiri
  const { data: last } = await d.admin.from("wa_group_msgs").select("from_me,auto,created_at").eq("session", session).eq("group_id", gid).eq("from_me", true).order("created_at", { ascending: false }).limit(1);
  if (last?.[0] && !last[0].auto && new Date(last[0].created_at) > new Date(row.created_at)) return;
  if (personal) text = tanda(text); // V273
  const { call } = await d.waha();
  await call("POST", "/api/startTyping", { session, chatId: gid }).catch(() => null);
  await d.sleep(Math.min(5000, 1200 + text.length * 25));
  await call("POST", "/api/stopTyping", { session, chatId: gid }).catch(() => null);
  const { data: mine2 } = await d.admin.from("wa_group_msgs").insert({ session, group_id: gid, sender: "", body: text, from_me: true, auto: "ai", quoted_id: m.id || null }).select("id").single();
  const r = await call("POST", "/api/sendText", { session, chatId: gid, text, reply_to: m.id || undefined });
  if (r?.ok) { const wid = r.json?.id?._serialized || r.json?.id || null; if (mine2 && wid) await d.admin.from("wa_group_msgs").update({ waha_id: String(wid) }).eq("id", mine2.id).then(() => null, () => null); }
  else if (mine2) await d.admin.from("wa_group_msgs").delete().eq("id", mine2.id);
}
