// Abe Din Auto – Edge Function hr-letter-ai (V165, V160 jenis surat, V161 fakta tambahan)
// Jana bahagian ayat surat HR dengan AI (Claude) MENGIKUT JENIS SURAT:
//   appointment / offer / contract : pembukaan, skop tugas, penutup
//   confirmation / increment / show_cause / warning / termination / general : pembukaan, isi, tindakan, penutup
// Data peribadi (nama, IC, gaji) TIDAK dihantar ke AI — hanya jawatan, jabatan, kategori, jenis pekerjaan
// dan butiran ringkas yang Owner taip sendiri (fakta kes). Fakta (gaji, tarikh, notis) diisi oleh sistem. Owner sahaja.
import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (v: unknown, max: number) => String(v ?? "").replace(/https?:\/\/\S+|www\.\S+/gi, "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

async function aiConfig() {
  let key = Deno.env.get("ANTHROPIC_API_KEY") || "", model = Deno.env.get("ANTHROPIC_MODEL") || "";
  if (!key || !model) { const { data: cfg } = await admin.rpc("ai_config_get"); key ||= cfg?.key || ""; model ||= cfg?.model || "claude-haiku-4-5"; }
  return { key, model };
}

const COMPANY = `ABE DIN AUTO, syarikat jual beli kereta terpakai (fokus Perodua Axia, jenama "King Axia") di Kubang Kerian, Kota Bharu, Kelantan. Operasi: jualan kereta tunai & pinjaman (bank, AEON, Chailease), pemeriksaan & penyediaan kereta, Puspakom, tukar nama, penghantaran kereta, pemasaran media sosial (TikTok/Facebook), layanan pelanggan WhatsApp.`;
const RULES = `Peraturan wajib:
- Bahasa Melayu Malaysia baku dan rasmi (gaya surat HR Malaysia). Bukan bahasa Indonesia, tiada loghat, tiada emoji.
- Rujuk penerima sebagai "tuan/puan". JANGAN sebut nama penerima. Nama lain yang ada dalam FAKTA TAMBAHAN boleh digunakan.
- JANGAN reka fakta: jangan tambah tarikh, masa, jumlah wang, tempoh, nama saksi, bukti atau kejadian yang tidak diberi dalam BUTIRAN atau FAKTA TAMBAHAN. Gunakan hanya fakta yang diberi.
- SETIAP fakta dalam FAKTA TAMBAHAN WAJIB dimasukkan ke dalam ayat surat di bahagian yang paling sesuai (pembukaan, tugas/isi, tindakan atau penutup). Jangan abaikan, jangan ubah maksudnya.
- JANGAN sebut gaji, elaun, tempoh notis, jumlah cuti, faedah atau seksyen undang-undang — semua itu diisi oleh sistem (kecuali jika ia dinyatakan dalam FAKTA TAMBAHAN).
- Tiada pautan, nombor telefon atau alamat.`;

type Spec = { task: string; schema: "tugas" | "isi" };
const SPEC: Record<string, Spec> = {
  appointment: { schema: "tugas", task: `Tulis bahagian SURAT PERLANTIKAN.
1. "pembukaan": 1 perenggan (2–3 ayat) mengalu-alukan perlantikan dan menyatakan peranan jawatan ini dalam ABE DIN AUTO.
2. "tugas": 6 hingga 8 skop tugas utama yang realistik dan khusus untuk jawatan ini. Setiap satu satu ayat ringkas bermula dengan kata kerja. Akhiri dengan tugas umum: menjalankan tugas lain yang diarahkan pengurusan dari semasa ke semasa.
3. "penutup": 1 perenggan (2 ayat) harapan dan ucapan selamat bertugas.` },
  offer: { schema: "tugas", task: `Tulis bahagian SURAT TAWARAN PEKERJAAN (tawaran, belum perlantikan muktamad).
1. "pembukaan": 1 perenggan (2–3 ayat) menyatakan syarikat berbesar hati MENAWARKAN jawatan ini selepas proses pemilihan, dan ringkasan peranan jawatan.
2. "tugas": 5 hingga 7 skop tugas utama yang dijangka, setiap satu ayat ringkas bermula dengan kata kerja. Akhiri dengan tugas umum yang diarahkan pengurusan.
3. "penutup": 1 perenggan (2 ayat) menjemput calon menerima tawaran dan menyatakan syarikat menantikan kehadiran mereka. Jangan ucap "selamat bertugas".` },
  contract: { schema: "tugas", task: `Tulis bahagian KONTRAK PEKERJAAN (perjanjian bertempoh antara syarikat dan pekerja; nada perjanjian, bukan ucapan alu-aluan).
1. "pembukaan": 1 perenggan (2 ayat) menyatakan kontrak ini mengandungi terma dan syarat pekerjaan yang dipersetujui bersama bagi jawatan ini.
2. "tugas": 6 hingga 8 tanggungjawab pekerja di bawah kontrak ini, setiap satu ayat ringkas bermula dengan kata kerja. Akhiri dengan tugas umum yang diarahkan pengurusan.
3. "penutup": 1 perenggan (2 ayat) bahawa kedua-dua pihak bersetuju mematuhi terma kontrak ini.` },
  confirmation: { schema: "isi", task: `Tulis bahagian SURAT PENGESAHAN JAWATAN (pekerja telah tamat tempoh percubaan dengan memuaskan).
1. "pembukaan": 1 perenggan (2–3 ayat) memaklumkan pengesahan jawatan selepas penilaian prestasi, disiplin dan kehadiran sepanjang tempoh percubaan.
2. "isi": 3 hingga 4 harapan pengurusan bagi tempoh perkhidmatan seterusnya, khusus untuk jawatan ini (ayat ringkas).
3. "tindakan": kosongkan (senarai kosong).
4. "penutup": 1 perenggan (2 ayat) penghargaan dan harapan.` },
  increment: { schema: "isi", task: `Tulis bahagian SURAT PELARASAN GAJI.
1. "pembukaan": 1 perenggan (2 ayat) memaklumkan pengurusan telah meluluskan pelarasan gaji sebagai penghargaan atas sumbangan dan prestasi (gunakan sebab dalam BUTIRAN jika ada).
2. "isi": 2 hingga 3 ayat ringkas tentang sebab atau asas pelarasan berdasarkan BUTIRAN sahaja. Jika BUTIRAN kosong, tulis asas umum (prestasi, komitmen, disiplin).
3. "tindakan": 1 hingga 2 harapan pengurusan selepas pelarasan.
4. "penutup": 1 perenggan (2 ayat) penghargaan dan harapan.` },
  show_cause: { schema: "isi", task: `Tulis bahagian SURAT TUNJUK SEBAB. Nada neutral dan adil: ini permintaan penjelasan, BUKAN keputusan atau tuduhan yang telah dibuktikan. Gunakan perkataan "didakwa" atau "dilaporkan".
1. "pembukaan": 1 perenggan (2 ayat) bahawa pengurusan telah menerima maklumat berkaitan perkara di bawah yang melibatkan tuan/puan dan memerlukan penjelasan.
2. "isi": 1 hingga 4 perkara yang dibangkitkan, ditulis semula secara rasmi DARIPADA BUTIRAN SAHAJA. Satu perkara satu ayat.
3. "tindakan": kosongkan (senarai kosong).
4. "penutup": 1 perenggan (2 ayat) bahawa pengurusan akan mempertimbangkan penjelasan secara adil sebelum sebarang keputusan dibuat.` },
  warning: { schema: "isi", task: `Tulis bahagian SURAT AMARAN. Nada tegas tetapi profesional dan tidak menghina.
1. "pembukaan": 1 perenggan (2 ayat) bahawa pengurusan telah meneliti perkara di bawah dan memutuskan untuk mengeluarkan amaran bertulis.
2. "isi": 1 hingga 3 perbuatan atau kesalahan, ditulis semula secara rasmi DARIPADA BUTIRAN SAHAJA.
3. "tindakan": 2 hingga 4 tindakan pembetulan yang dijangka daripada pekerja, berkaitan langsung dengan kesalahan itu (ayat ringkas bermula dengan kata kerja).
4. "penutup": 1 perenggan (2 ayat) harapan pekerja memperbaiki diri.` },
  termination: { schema: "isi", task: `Tulis bahagian SURAT PENAMATAN PERKHIDMATAN. Nada neutral, rasmi dan bermaruah.
1. "pembukaan": 1 perenggan (1–2 ayat) memaklumkan keputusan pengurusan menamatkan perkhidmatan tuan/puan.
2. "isi": 1 hingga 3 ayat yang menyatakan sebab penamatan DARIPADA BUTIRAN SAHAJA. Jika BUTIRAN kosong, pulangkan senarai kosong.
3. "tindakan": kosongkan (senarai kosong).
4. "penutup": 1 perenggan (1–2 ayat) ucapan terima kasih atas perkhidmatan dan semoga berjaya (sesuaikan nada jika sebab ialah salah laku: ringkas dan neutral).` },
  general: { schema: "isi", task: `Tulis SURAT HR RASMI berdasarkan TAJUK dan BUTIRAN yang diberi.
1. "pembukaan": 1 perenggan (2 ayat) memperkenalkan perkara surat.
2. "isi": 2 hingga 5 perenggan atau perkara utama berdasarkan BUTIRAN sahaja.
3. "tindakan": tindakan yang diminta daripada penerima jika ada, jika tiada senarai kosong.
4. "penutup": 1 perenggan (1–2 ayat) penutup rasmi.` },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user?.id) return json({ error: "Sila log masuk semula." }, 401);
    const { data: prof } = await admin.from("profiles").select("role,enabled").eq("id", u.user.id).maybeSingle();
    if (prof?.role !== "owner" || prof?.enabled === false) return json({ error: "Owner sahaja." }, 403);

    const b = await req.json().catch(() => ({}));
    const kind = Object.hasOwn(SPEC, String(b.kind || "")) ? String(b.kind) : "appointment";
    const spec = SPEC[kind];
    const jawatan = clean(b.jawatan, 80), jabatan = clean(b.jabatan, 80), kategori = clean(b.kategori, 60), jenis = clean(b.jenis, 40);
    const tajuk = clean(b.tajuk, 150), butiran = clean(b.butiran, 1500), fakta = String(b.fakta ?? "").split(/\n+/).map((x) => clean(x, 300)).filter(Boolean).slice(0, 12);
    if (!jawatan && kind !== "general") return json({ error: "Isi jawatan staff dalam profil HR dahulu." }, 400);
    if (["show_cause", "warning"].includes(kind) && butiran.length < 10 && !fakta.length) return json({ error: "Tulis butiran perkara/kesalahan dahulu." }, 400);
    if (kind === "general" && !tajuk) return json({ error: "Tulis tajuk surat dahulu." }, 400);

    const { key, model } = await aiConfig();
    if (!key) return json({ error: "Kunci AI belum ditetapkan." }, 500);
    const prompt = `Anda penulis surat rasmi HR untuk ${COMPANY}

${spec.task}

Maklumat:
- Jawatan penerima: ${jawatan || "-"}
- Jabatan: ${jabatan || "-"}
- Kategori staff: ${kategori || "-"}
- Jenis pekerjaan: ${jenis || "-"}${tajuk ? `\n- TAJUK: ${tajuk}` : ""}
- BUTIRAN (daripada pengurusan): ${butiran || "(tiada)"}
- FAKTA TAMBAHAN (wajib dimasukkan dalam surat): ${fakta.length ? fakta.map((x, i) => `\n  ${i + 1}. ${x}`).join("") : "(tiada)"}

${RULES}`;
    const tool = spec.schema === "tugas"
      ? { name: "surat_hr", description: "Bahagian ayat surat HR.", input_schema: { type: "object", properties: { pembukaan: { type: "string" }, tugas: { type: "array", items: { type: "string" }, minItems: 4, maxItems: 12 }, penutup: { type: "string" } }, required: ["pembukaan", "tugas", "penutup"] } }
      : { name: "surat_hr", description: "Bahagian ayat surat HR.", input_schema: { type: "object", properties: { pembukaan: { type: "string" }, isi: { type: "array", items: { type: "string" }, maxItems: 10 }, tindakan: { type: "array", items: { type: "string" }, maxItems: 5 }, penutup: { type: "string" } }, required: ["pembukaan", "isi", "tindakan", "penutup"] } };
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: 2500, temperature: 0.4, tools: [tool], tool_choice: { type: "tool", name: "surat_hr" }, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(45000),
    });
    const out = await r.json();
    if (!r.ok) return json({ error: "AI gagal: " + (out?.error?.message || r.status) }, 502);
    const t = (out.content || []).find((c: any) => c.type === "tool_use")?.input || {};
    const list = (v: unknown, n: number) => (Array.isArray(v) ? v : []).map((x: unknown) => clean(x, 400)).filter(Boolean).slice(0, n);
    // tugas/isi boleh lebih panjang bila ada fakta tambahan
    const extra = Math.min(4, fakta.length);
    const res: Record<string, unknown> = { kind, pembukaan: clean(t.pembukaan, 700), penutup: clean(t.penutup, 500) };
    if (spec.schema === "tugas") {
      res.tugas = list(t.tugas, 8 + extra);
      if (!res.pembukaan || (res.tugas as string[]).length < 4) return json({ error: "AI tidak memulangkan kandungan lengkap. Cuba lagi." }, 502);
    } else {
      res.isi = list(t.isi, 6 + extra); res.tindakan = list(t.tindakan, 5);
      if (!res.pembukaan) return json({ error: "AI tidak memulangkan kandungan lengkap. Cuba lagi." }, 502);
    }
    return json(res);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
