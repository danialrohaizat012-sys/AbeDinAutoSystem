// V253: buat salinan kecil gambar kereta (240/720/1200, webp) SEKALI sahaja dan simpan dalam bucket gambar-kecil.
// Ganti Supabase Image Transformations supaya tiada caj. Gambar asal hanya dibaca. Satu gambar setiap panggilan (had CPU).
// verify_jwt = false; hanya token dalaman (gambar_kecil_token) boleh memanggil, melalui cron gambar_kecil_jalan().
import { ImageMagick, initializeImageMagick, MagickFormat, MagickGeometry, MagickReadSettings } from "npm:@imagemagick/magick-wasm@0.0.35";
const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, authorization: "Bearer " + KEY };
await initializeImageMagick(await Deno.readFile(new URL("magick.wasm", import.meta.resolve("npm:@imagemagick/magick-wasm@0.0.35"))));
const SAIZ = [1200, 720, 240];
const rpc = async (fn: string, body: unknown) => {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify(body) });
  const t = await r.text(); if (!r.ok) throw new Error(t.slice(0, 200)); return t ? JSON.parse(t) : null;
};
const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  const { token } = await req.json().catch(() => ({}));
  if (typeof token !== "string" || token.length < 40) return json({ error: "Tidak dibenarkan" }, 403);
  let job: any;
  try { job = await rpc("gambar_kecil_ambil", { p_token: token }); } catch (_) { return json({ error: "Tidak dibenarkan" }, 403); }
  if (!job) return json({ ok: true, kosong: true });
  const siap = (ralat: string | null) => rpc("gambar_kecil_siap", { p_token: token, p_bucket: job.bucket, p_name: job.name, p_padam: job.padam, p_ralat: ralat });
  const laluan = SAIZ.map((w) => `${w}/${job.bucket}/${job.name}.webp`);
  try {
    if (job.padam) { // gambar asal sudah dibuang: buang salinannya juga
      const d = await fetch(`${URL_}/storage/v1/object/gambar-kecil`, { method: "DELETE", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ prefixes: laluan }) });
      if (!d.ok) throw new Error("padam " + d.status); await d.text(); await siap(null); return json({ ok: true, padam: true });
    }
    const r = await fetch(`${URL_}/storage/v1/object/${job.bucket}/${enc(job.name)}`, { headers: H });
    if (!r.ok) throw new Error("baca " + r.status);
    const asal = new Uint8Array(await r.arrayBuffer());
    const set = new MagickReadSettings(); set.setDefine(MagickFormat.Jpeg, "size", "1200x1200");
    const hasil: Uint8Array[] = [];
    ImageMagick.read(asal, set, (img) => {
      img.autoOrient(); img.strip(); img.settings.setDefine(MagickFormat.WebP, "method", "2");
      for (const w of SAIZ) { const g = new MagickGeometry(w, w); g.greater = true; img.resize(g); img.quality = w > 1000 ? 76 : 74; img.write(MagickFormat.WebP, (d) => { hasil.push(new Uint8Array(d)); }); }
    });
    await Promise.all(laluan.map(async (p, i) => {
      const u = await fetch(`${URL_}/storage/v1/object/gambar-kecil/${enc(p)}`, { method: "POST", headers: { ...H, "content-type": "image/webp", "cache-control": "max-age=31536000", "x-upsert": "true" }, body: hasil[i] });
      const t = await u.text(); if (!u.ok) throw new Error("simpan " + u.status + " " + t.slice(0, 120));
    }));
    await siap(null);
    return json({ ok: true, asal: asal.length, kecil: hasil.map((x) => x.length) });
  } catch (e) { const m = String((e as Error)?.message || e); await siap(m).catch(() => null); return json({ error: m }, 500); }
});

