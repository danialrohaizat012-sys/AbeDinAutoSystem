// Abe Din Auto – Edge Function permohonan-docs (V133)
// Awam: muat naik dokumen sokongan untuk permohonan yang BARU disimpan melalui submit_buyer_application.
//  - action "start" : sahkan permohonan (wujud, < 2 jam, belum ada dokumen), keluarkan URL muat naik bertoken
//  - action "finish": senaraikan fail dalam folder permohonan, simpan senarai ke buyer_applications.documents
// Fail disimpan dalam bucket peribadi permohonan-docs/<application_id>/<slot>-<n>.<ext>.
import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

const BUCKET = "permohonan-docs";
const SLOTS: Record<string, number> = { ic_depan: 1, ic_belakang: 1, lesen_depan: 1, lesen_belakang: 1, bank: 12, slip: 6, ssm: 3, kad_pencen: 2, slip_pencen: 6, kwsp: 3, bil_utiliti: 3 };
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };
const MAX_FILE = 8 * 1024 * 1024, MAX_TOTAL = 60 * 1024 * 1024, WINDOW_MS = 2 * 3600 * 1000;
const NAME_RE = /^(ic_depan|ic_belakang|lesen_depan|lesen_belakang|bank|slip|ssm|kad_pencen|slip_pencen|kwsp|bil_utiliti)-(\d{1,2})\.(jpg|png|webp|pdf)$/;
const isUuid = (v: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ""));

async function ipHash(req: Request) {
  const ip = (req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0] || "x").trim();
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ada-permohonan:" + ip));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

// Permohonan mesti wujud, aktif, baru (< 2 jam) — hanya pemohon yang baru hantar tahu ID ini.
async function application(id: string) {
  const { data, error } = await admin.from("buyer_applications")
    .select("id,created_at,deleted_at,documents").eq("id", id).maybeSingle();
  if (error) throw new Error("db");
  if (!data || data.deleted_at) return { err: "Permohonan tidak dijumpai.", status: 404 };
  if (Date.now() - new Date(data.created_at).getTime() > WINDOW_MS)
    return { err: "Masa muat naik dokumen telah tamat. Sila hantar dokumen melalui WhatsApp.", status: 410 };
  return { row: data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Kaedah tidak sah." }, 405);
  try {
    const len = Number(req.headers.get("content-length") || 0);
    if (len > 20000) return json({ error: "Permintaan terlalu besar." }, 413);
    const body = await req.json().catch(() => null);
    if (!body || !isUuid(body.application_id)) return json({ error: "Permintaan tidak sah." }, 400);
    const id = String(body.application_id).toLowerCase();
    const a = await application(id);
    if ("err" in a) return json({ error: a.err }, a.status);
    const already = Array.isArray(a.row.documents) && a.row.documents.length > 0;

    if (body.action === "start") {
      if (already) return json({ error: "Dokumen untuk permohonan ini sudah diterima." }, 409);
      const files = Array.isArray(body.files) ? body.files : [];
      if (!files.length || files.length > 30) return json({ error: "Bilangan fail tidak sah." }, 400);
      const used: Record<string, number> = {};
      let total = 0;
      const plan: { slot: string; path: string }[] = [];
      for (const f of files) {
        const slot = String(f?.slot || ""), mime = String(f?.mime || ""), size = Number(f?.size || 0);
        if (!(slot in SLOTS) || !EXT[mime]) return json({ error: "Jenis dokumen tidak dibenarkan." }, 400);
        if (!(size > 0 && size <= MAX_FILE)) return json({ error: "Setiap fail mesti kurang daripada 8 MB." }, 400);
        used[slot] = (used[slot] || 0) + 1;
        if (used[slot] > SLOTS[slot]) return json({ error: "Terlalu banyak fail untuk satu jenis dokumen." }, 400);
        total += size;
        plan.push({ slot, path: `${id}/${slot}-${used[slot]}.${EXT[mime]}` });
      }
      if (total > MAX_TOTAL) return json({ error: "Jumlah saiz dokumen terlalu besar (maksimum 60 MB)." }, 400);

      const rate = await admin.rpc("permohonan_rate_ok", { p_kind: "upload", p_ip: await ipHash(req), p_ip_limit: 10, p_ip_minutes: 60, p_global_limit: 200 });
      if (rate.error) return json({ error: "Sistem sibuk. Cuba lagi sebentar." }, 503);
      if (rate.data !== true) return json({ error: "Terlalu banyak cubaan muat naik. Cuba lagi kemudian." }, 429);

      const uploads = [];
      for (const p of plan) {
        const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(p.path, { upsert: true });
        if (error || !data?.token) return json({ error: "Muat naik tidak dapat disediakan. Cuba lagi." }, 502);
        uploads.push({ slot: p.slot, path: data.path || p.path, token: data.token });
      }
      return json({ ok: true, uploads });
    }

    if (body.action === "finish") {
      if (already) return json({ ok: true, count: a.row.documents.length });
      const { data: objs, error } = await admin.storage.from(BUCKET).list(id, { limit: 100 });
      if (error) return json({ error: "Dokumen tidak dapat disemak. Cuba lagi." }, 502);
      const docs = (objs || []).map((o: any) => {
        const m = NAME_RE.exec(String(o?.name || ""));
        if (!m) return null;
        return { slot: m[1], name: o.name, path: `${id}/${o.name}`, mime: o.metadata?.mimetype || MIME[m[3]], size: Number(o.metadata?.size || 0) };
      }).filter(Boolean);
      if (!docs.length) return json({ error: "Tiada dokumen diterima. Cuba muat naik semula." }, 400);
      const { error: ue } = await admin.from("buyer_applications").update({ documents: docs }).eq("id", id);
      if (ue) return json({ error: "Dokumen tidak dapat direkodkan. Cuba lagi." }, 502);
      return json({ ok: true, count: docs.length });
    }

    return json({ error: "Tindakan tidak sah." }, 400);
  } catch {
    return json({ error: "Ralat sistem. Cuba lagi sebentar." }, 500);
  }
});
