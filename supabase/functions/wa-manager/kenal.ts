// V209: Kenal setiap chat – AI belajar sejarah penuh setiap chat (kedua-dua pihak) dan simpan profil chat itu
// (hubungan, panggilan, kata ganti, gaya, isu/topik biasa, isu semasa). Dikemas kini bila lapuk (3 hari) atau 15+ mesej baharu; nombor peribadi: setiap 5 mesej baharu (V276, jimat kos).
export async function kenalChat(admin: any, askTool: any, c: any, personal: boolean, force = false): Promise<string> {
  const base = () => admin.from("wa_messages").select("id", { count: "exact", head: true }).eq("session", c.session).eq("chat_id", c.chat_id).or("auto.is.null,auto.neq.ai");
  const { count } = await base();
  const n = count || 0;
  if (!force && c.ai_kenal && c.ai_kenal_at && Date.now() - new Date(c.ai_kenal_at).getTime() < 3 * 864e5 && n - (c.ai_kenal_n || 0) < (personal ? 5 : 15)) return c.ai_kenal;
  if (n < 4) return c.ai_kenal || "";
  const { data } = await admin.from("wa_messages").select("direction,body,created_at,auto").eq("session", c.session).eq("chat_id", c.chat_id)
    .gte("created_at", new Date(Date.now() - 365 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(400);
  const me = personal ? "Saya" : "Kedai", dia = personal ? "Dia" : "Pelanggan";
  const lines: string[] = [];
  let len = 0;
  for (const m of data || []) {
    if (m.auto === "ai" || m.auto === "bot") continue; // jangan belajar daripada balasan AI sendiri
    const t = String(m.body || "").trim();
    if (!t) continue;
    const d = new Date(new Date(m.created_at).getTime() + 8 * 3600e3).toISOString().slice(5, 10).split("-").reverse().join("/");
    const line = `[${d}] ${m.direction === "in" ? dia : me}: ${t.slice(0, 300)}`;
    if (len + line.length > 20000) break;
    lines.push(line); len += line.length + 1;
  }
  if (lines.length < 4) return c.ai_kenal || "";
  const system = `Anda menganalisis SATU chat WhatsApp untuk membantu AI membalas chat ini kelak tepat seperti ${personal ? "pemilik nombor (\"Saya\")" : "kedai (\"Kedai\")"}. Setiap chat berbeza: orang lain, hubungan lain, isu lain. Tulis ringkas, padat, dalam Bahasa Melayu, berdasarkan bukti dalam chat sahaja (jangan reka).
Privasi: jangan salin nombor IC, akaun bank, kata laluan, OTP, alamat penuh, atau butiran kesihatan/rahsia; sebut jenis perkara sahaja jika perlu (cth. "pernah urus hal dokumen").
Loghat pemilik ialah Kelantan (klate) jika dia guna kata seperti kawe/ambo/gapo/mano/dok. Balasan AI lama telah dibuang; hanya mesej sebenar ${me} digunakan sebagai contoh gaya.`;
  const user = `Nama kenalan dalam telefon (label simpanan, bukan semestinya nama panggilan): ${c.name || "(tiada)"}\nChat (terbaru dahulu):\n${lines.join("\n")}`;
  const tool = { name: "kenal", description: "Profil chat ini.", input_schema: { type: "object", properties: {
    hubungan: { type: "string", description: `Siapa orang ini kepada ${me} (kawan rapat, keluarga, staff, pelanggan, rakan niaga...) dan tahap kemesraan` },
    panggilan: { type: "string", description: `Nama/gelaran yang ${me} sendiri tulis untuk memanggil orang ini (tepat seperti ditulis). Mesti ada bukti: mesej ${me} sendiri yang menulis nama itu kepadanya; tulis nama, kemudian ' — bukti: "<mesej>"'. Nama yang DIA guna untuk ${me}, label kenalan, atau nama daripada balasan AI BUKAN panggilan. Kosong jika tiada bukti.` },
    kata_ganti: { type: "string", description: `Kata ganti yang ${me} guna untuk diri sendiri dan untuk orang ini (cth. aku/mu, kawe/demo, saya/bos)` },
    gaya: { type: "string", description: `Cara ${me} menulis kepada orang ini: panjang mesej, loghat, ejaan, ulangan huruf, emotikon, bahasa, + 3-6 contoh mesej sebenar ${me}` },
    topik: { type: "string", description: `Perkara/isu yang biasa dibincang dalam chat ini dan cara ${me} biasa respon setiap satu` },
    isu_semasa: { type: "string", description: "Isu/perkara terkini yang masih berjalan atau belum selesai (dengan tarikh), atau kosong" },
    dah_selesai: { type: "string", description: "Perkara baru-baru ini yang SUDAH selesai (jangan dibangkitkan lagi), atau kosong" },
    janji: { type: "string", description: `Apa yang ${me} sendiri sudah janji, putuskan atau beritahu dan masih terpakai (dengan tarikh), atau kosong` },
    mood: { type: "string", description: "Nada/mood Dia dalam mesej terkini" },
    jangan: { type: "string", description: `Perkara yang ${me} selalu jawab sendiri/berhati-hati dalam chat ini, atau perkara yang AI tak patut sentuh` },
  }, required: ["hubungan", "panggilan", "kata_ganti", "gaya", "topik"] } };
  const o = await askTool(system, user, tool, 2000);
  // panggilan yang sama dengan label kenalan (cth. "napi 2" -> "napi") atau tanpa bukti dibuang
  const nama = String(o.panggilan || "").split(/—|-\s*bukti/)[0].trim().toLowerCase();
  const label = String(c.name || "").toLowerCase().split(/[^\p{L}]+/u).filter((w: string) => w.length > 2);
  if (!nama || !/bukti/i.test(String(o.panggilan)) || label.some((w: string) => nama.split(/[^\p{L}]+/u).includes(w))) o.panggilan = "";
  const txt = [
    `Hubungan: ${o.hubungan || "-"}`,
    `Panggilan untuk dia: ${o.panggilan || "(tiada – jangan sebut nama)"}`,
    `Kata ganti: ${o.kata_ganti || "-"}`,
    `Gaya ${me} dengan dia: ${o.gaya || "-"}`,
    `Topik biasa: ${o.topik || "-"}`,
    o.isu_semasa ? `Isu semasa: ${o.isu_semasa}` : "",
    o.dah_selesai ? `Sudah selesai: ${o.dah_selesai}` : "",
    o.janji ? `Janji/keputusan ${me}: ${o.janji}` : "",
    o.mood ? `Mood terkini: ${o.mood}` : "",
    o.jangan ? `Berhati-hati: ${o.jangan}` : "",
  ].filter(Boolean).join("\n").slice(0, 4000);
  await admin.from("wa_contacts").update({ ai_kenal: txt, ai_kenal_at: new Date().toISOString(), ai_kenal_n: n }).eq("id", c.id);
  return txt;
}

// Belajar beberapa chat sekali gus. mod "aktif" = chat ada mesej masuk 24 jam lalu (cron malam); "belum" = chat yang belum ada profil (mula-mula).
export async function kenalBanyak(admin: any, askTool: any, session: string | null, personalOf: (s: string) => Promise<boolean>, mod: "aktif" | "belum", limit = 15) {
  let q = admin.from("wa_contacts").select("*").not("last_in_at", "is", null).order("last_in_at", { ascending: false }).limit(limit);
  if (session) q = q.eq("session", session);
  q = mod === "aktif" ? q.gte("last_in_at", new Date(Date.now() - 864e5).toISOString()) : q.is("ai_kenal", null).or("ai_kenal_n.is.null,ai_kenal_n.neq.-1");
  const { data } = await q;
  let done = 0;
  const list = data || [];
  for (let i = 0; i < list.length; i += 4) { // 4 chat serentak supaya tak lepas had masa
    await Promise.all(list.slice(i, i + 4).map(async (c: any) => {
      try {
        const r = await kenalChat(admin, askTool, c, await personalOf(c.session), mod === "aktif");
        if (!r && mod === "belum") await admin.from("wa_contacts").update({ ai_kenal_n: -1 }).eq("id", c.id); // terlalu sedikit mesej: langkau
        done++;
      } catch (e) { console.error("kenal:", c.id, String(e)); }
    }));
  }
  const { count } = mod === "belum" ? await (session ? admin.from("wa_contacts").select("id", { count: "exact", head: true }).eq("session", session) : admin.from("wa_contacts").select("id", { count: "exact", head: true }))
    .not("last_in_at", "is", null).is("ai_kenal", null).or("ai_kenal_n.is.null,ai_kenal_n.neq.-1") : { count: 0 };
  return { done, baki: count || 0 };
}
