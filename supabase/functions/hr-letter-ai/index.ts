// Abe Din Auto – Edge Function hr-letter-ai (V165)
// Jana bahagian ayat SURAT PERLANTIKAN dengan AI (Claude): perenggan pembuka, skop tugas, penutup.
// Data peribadi (nama, IC, gaji) TIDAK dihantar ke AI — hanya jawatan, jabatan, kategori & jenis pekerjaan.
// Fakta (gaji, tarikh, cuti, notis) diisi oleh sistem, bukan AI. Owner sahaja.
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
    const jawatan = clean(b.jawatan, 80), jabatan = clean(b.jabatan, 80), kategori = clean(b.kategori, 60), jenis = clean(b.jenis, 40);
    if (!jawatan) return json({ error: "Isi jawatan staff dalam profil HR dahulu." }, 400);

    const { key, model } = await aiConfig();
    if (!key) return json({ error: "Kunci AI belum ditetapkan." }, 500);
    const prompt = `Anda penulis surat rasmi HR untuk ABE DIN AUTO, syarikat jual beli kereta terpakai (fokus Perodua Axia, jenama "King Axia") di Kubang Kerian, Kota Bharu, Kelantan. Operasi: jualan kereta tunai & pinjaman (bank, AEON, Chailease), pemeriksaan & penyediaan kereta, Puspakom, tukar nama, penghantaran kereta, pemasaran media sosial (TikTok/Facebook), layanan pelanggan WhatsApp.

Tulis bahagian SURAT PERLANTIKAN untuk:
- Jawatan: ${jawatan}
- Jabatan: ${jabatan || "-"}
- Kategori staff: ${kategori || "-"}
- Jenis pekerjaan: ${jenis || "-"}

Pulangkan:
1. "pembukaan": 1 perenggan (2–3 ayat) mengalu-alukan perlantikan dan menyatakan peranan jawatan ini dalam ABE DIN AUTO.
2. "tugas": 6 hingga 8 skop tugas utama yang realistik dan khusus untuk jawatan ini dalam perniagaan kereta terpakai. Setiap satu satu ayat ringkas bermula dengan kata kerja (cth. "Melayan…", "Menyediakan…"). Akhiri dengan satu tugas umum: menjalankan tugas lain yang diarahkan pengurusan dari semasa ke semasa.
3. "penutup": 1 perenggan (2 ayat) harapan dan ucapan selamat bertugas.

Peraturan wajib:
- Bahasa Melayu Malaysia baku dan rasmi (gaya surat HR Malaysia). Bukan bahasa Indonesia, tiada loghat, tiada emoji.
- JANGAN sebut nama, gaji, elaun, tarikh, tempoh, jumlah cuti, notis, faedah, bonus, komisen, sasaran jualan berangka atau janji — semua itu diisi oleh sistem.
- Tiada pautan, nombor telefon atau alamat.`;
    const tool = { name: "surat_perlantikan", description: "Bahagian ayat surat perlantikan.", input_schema: { type: "object", properties: { pembukaan: { type: "string" }, tugas: { type: "array", items: { type: "string" }, minItems: 6, maxItems: 8 }, penutup: { type: "string" } }, required: ["pembukaan", "tugas", "penutup"] } };
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: 1500, temperature: 0.5, tools: [tool], tool_choice: { type: "tool", name: "surat_perlantikan" }, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(45000),
    });
    const out = await r.json();
    if (!r.ok) return json({ error: "AI gagal: " + (out?.error?.message || r.status) }, 502);
    const t = (out.content || []).find((c: any) => c.type === "tool_use")?.input || {};
    const tugas = (Array.isArray(t.tugas) ? t.tugas : []).map((x: unknown) => clean(x, 260)).filter(Boolean).slice(0, 8);
    const res = { pembukaan: clean(t.pembukaan, 700), tugas, penutup: clean(t.penutup, 500) };
    if (!res.pembukaan || tugas.length < 4) return json({ error: "AI tidak memulangkan kandungan lengkap. Cuba lagi." }, 502);
    return json(res);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
