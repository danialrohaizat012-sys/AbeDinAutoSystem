// Abe Din Auto – Semakan Serahan (V213): semakan akhir sebelum kereta diserahkan kepada pelanggan.
// Jadual: delivery_checks. Senarai jualan dibaca melalui RPC serahan_list(p_days) kerana staff Operasi tidak boleh baca jadual sales.
// Foto: bucket checklist-photos, folder serahan/<sale_id>/. Laporan pelanggan: serahan-laporan.html?t=<share_token>.
// Semakan staff sahaja (tiada tandatangan pelanggan sejak V217).
// Akses: owner, operations, sales_advisor. Item wajib disemak semula di pelayan (trigger delivery_checks_before).

export const SECTIONS = [
  { k: "dok", t: "Dokumen dan bayaran", items: [
    { k: "bayar", t: "Bayaran penuh / loan diluluskan" },
    { k: "geran", t: "Geran / dokumen pemilikan" },
    { k: "tukar_nama", t: "Tukar nama JPJ siap" },
    { k: "b7", t: "Borang Puspakom B7 sudah diambil" },
    { k: "roadtax", t: "Roadtax aktif" },
    { k: "insurans", t: "Insurans aktif" },
    { k: "warranty", t: "Kad warranty AEON 1 tahun", aeon: true }
  ]},
  { k: "aks", t: "Kunci dan aksesori", items: [
    { k: "kunci", t: "Kunci / remote diserahkan", count: true },
    { k: "spare", t: "Tayar spare, jack dan spanar" },
    { k: "plat", t: "Plat nombor dipasang" },
    { k: "buku", t: "Buku manual dan buku servis", optional: true }
  ]},
  { k: "fungsi", t: "Fungsi akhir", items: [
    { k: "amaran", t: "Tiada lampu amaran di dashboard" },
    { k: "aircond", t: "Aircond sejuk", temp: true },
    { k: "lampu", t: "Lampu, signal dan hon" },
    { k: "elektrik", t: "Power window dan central lock" },
    { k: "brek", t: "Brek dan pandu uji ringkas" },
    { k: "tayar_bateri", t: "Tekanan tayar dan bateri" }
  ]},
  { k: "bersih", t: "Kebersihan", items: [
    { k: "cuci", t: "Cuci luar dan dalam, bau dalaman" },
    { k: "kosmetik", t: "Tiada calar atau kemek baharu" }
  ]},
  { k: "serah", t: "Serahan", items: [
    { k: "minyak", t: "Isi minyak RM50" },
    { k: "hamper", t: "Hamper diberi" },
    { k: "minyak_wangi", t: "Minyak wangi diletak" },
    { k: "servis_next", t: "Servis seterusnya dicatat", service: true }
  ]}
];
export const PHOTO_SLOTS = [["depan", "Depan"], ["belakang", "Belakang"], ["kiri", "Kiri"], ["kanan", "Kanan"]];
const ALL = SECTIONS.flatMap(s => s.items);
const isAeon = r => /aeon/i.test(r?.loan_lender || "");
export const requiredKeys = r => ALL.filter(i => !i.optional && (!i.aeon || isAeon(r))).map(i => i.k);
const BUCKET = "checklist-photos";
const VIDEO_BUCKET = "serahan-video";
const VIDEO_MAX_MB = 50;          // had bucket serahan-video
const VIDEO_TARGET_MB = 10;       // video lebih besar dikecilkan sendiri sebelum dimuat naik
const VIDEO_SOURCE_MAX_MB = 1000; // had fail asal yang boleh dipilih untuk dikecilkan

// V253: hentikan kerja yang senyap terlalu lama supaya skrin tidak tersekat (contoh: kekal 0% di iPhone).
function withStall(run, ms, onStall) {
  return new Promise((res, rej) => {
    let t = null, over = false;
    const fin = fn => x => { if (over) return; over = true; clearTimeout(t); fn(x); };
    const no = fin(rej), ok = fin(res);
    const beat = () => { if (over) return; clearTimeout(t); t = setTimeout(() => { try { onStall?.(); } catch (_) {} no(new Error("Proses video tersekat")); }, ms); };
    beat(); Promise.resolve().then(() => run(beat)).then(ok, no);
  });
}
const videoRate = dur => Math.round(Math.min(2500000, Math.max(350000, VIDEO_TARGET_MB * 0.9 * 8 * 1048576 / dur - 192000)));

// Cara utama (V253): nyahkod dan kod semula terus dengan WebCodecs. Tidak perlu memainkan video, jadi tidak terhalang oleh sekatan main automatik iPhone.
async function compressFast(file, onProgress) {
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") throw new Error("Tiada WebCodecs");
  let conv = null, input = null;
  try {
    return await withStall(async beat => {
      const M = await import("../assets/vendor/mediabunny-1.66.8.min.js"); beat();
      input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
      const track = await input.getPrimaryVideoTrack(); if (!track) throw new Error("Tiada gambar dalam video");
      const dur = await input.computeDuration(); if (!isFinite(dur) || dur <= 0) throw new Error("Tempoh video tidak sah");
      const W = await track.getDisplayWidth(), H = await track.getDisplayHeight(), k = Math.min(1, 1280 / Math.max(W, H));
      const width = Math.max(2, Math.round(W * k / 2) * 2), height = Math.max(2, Math.round(H * k / 2) * 2);
      const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: "in-memory" }), target: new M.BufferTarget() });
      conv = await M.Conversion.init({ input, output, tracks: "primary", showWarnings: false, tags: {},
        video: { width, height, fit: "fill", codec: "avc", bitrate: videoRate(dur), allowTransformationMetadata: false } });
      if (!conv.isValid || conv.discardedTracks.some(d => d.track.type === "video")) throw new Error("Format video tidak disokong");
      conv.onProgress = p => { beat(); onProgress(Math.min(0.99, p)); };
      beat(); await conv.execute();
      const buf = output.target.buffer; if (!buf?.byteLength) throw new Error("Hasil video kosong");
      onProgress(1); return new File([buf], "video.mp4", { type: "video/mp4" });
    }, 20000, () => conv?.cancel()?.catch?.(() => {}));
  } finally { try { input?.dispose?.(); } catch (_) {} }
}
export async function compressVideo(file, onProgress = () => {}) {
  try { return await compressFast(file, onProgress); }
  catch (err) { console.warn("compressFast", err); return compressByPlayback(file, onProgress); }
}

// Cara sandaran untuk pelayar lama: main semula ke kanvas (maks 1280px) dan rakam semula dengan MediaRecorder
// pada kadar data yang disasarkan ~9.5 MB. Masa proses lebih kurang sama dengan panjang video.
async function compressByPlayback(file, onProgress = () => {}) {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) throw new Error("Pelayar ini tidak boleh mengecilkan video");
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "auto"; v.src = url;
  v.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1";
  document.body.appendChild(v);
  let ac = null, stopped = false;
  try { return await withStall(async beat => {
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error("Video tidak dapat dibaca")); });
    const dur = v.duration; if (!isFinite(dur) || dur <= 0) throw new Error("Tempoh video tidak sah");
    const k = Math.min(1, 1280 / Math.max(v.videoWidth || 1280, v.videoHeight || 720));
    const w = Math.max(2, Math.round((v.videoWidth || 1280) * k / 2) * 2), h = Math.max(2, Math.round((v.videoHeight || 720) * k / 2) * 2);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const cx = cv.getContext("2d");
    const stream = cv.captureStream(30);
    let withAudio = false;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; ac = new AC();
      // iPhone: resume() boleh menunggu selama-lamanya tanpa sentuhan pengguna
      await Promise.race([ac.resume(), new Promise(res => setTimeout(res, 1000))]); if (ac.state !== "running") throw new Error("Audio disekat");
      const src = ac.createMediaElementSource(v), dest = ac.createMediaStreamDestination(); src.connect(dest);
      dest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); withAudio = true;
    } catch (_) { v.muted = true; }
    const types = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    const mimeType = types.find(t => MediaRecorder.isTypeSupported(t)) || "";
    const vbps = Math.round(Math.min(2500000, Math.max(350000, (VIDEO_TARGET_MB * 0.95 * 8 * 1048576) / dur - (withAudio ? 96000 : 0))));
    const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: vbps, audioBitsPerSecond: 96000 });
    const chunks = []; rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise(res => { rec.onstop = res; });
    let last = -1;
    const draw = () => {
      if (stopped) return;
      if (v.currentTime !== last) { last = v.currentTime; beat(); }
      try { cx.drawImage(v, 0, 0, w, h); } catch (_) {}
      onProgress(Math.min(0.99, v.currentTime / dur));
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw); else requestAnimationFrame(draw);
    };
    rec.start(1000);
    try { await v.play(); } catch (_) { v.muted = true; await v.play(); } // jika pelayar halang bunyi, teruskan tanpa bunyi
    draw();
    await new Promise((res, rej) => { v.onended = res; v.onerror = () => rej(new Error("Video terhenti semasa diproses")); });
    stopped = true; cx.drawImage(v, 0, 0, w, h); rec.stop(); await done;
    stream.getTracks().forEach(t => t.stop());
    const type = (rec.mimeType || mimeType || "video/webm").split(";")[0];
    const blob = new Blob(chunks, { type }); onProgress(1);
    if (!blob.size) throw new Error("Hasil video kosong");
    return new File([blob], "video." + (type.includes("mp4") ? "mp4" : "webm"), { type });
  }, 10000); } finally {
    stopped = true; try { v.pause(); } catch (_) {} v.remove(); URL.revokeObjectURL(url); try { ac && ac.close(); } catch (_) {}
  }
}

const CSS = `
:host{display:block;--bg:#0a0a09;--card:#151412;--fg:#f4efe2;--mute:#a69f8c;--line:#2e2a20;--soft:#1e1c17;--pri:#e8b10b;--pri-fg:#141000;
 --ok:#3fae6b;--ok-bg:#12321f;--ng:#e0473f;--ng-bg:#3a1513;--wt:#e8b10b;--wt-bg:#2b2410;color:var(--fg);font:15px/1.45 Inter,-apple-system,"Segoe UI",system-ui,sans-serif;color-scheme:dark}
*{box-sizing:border-box}button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer}
.wrap{display:flex;flex-direction:column;gap:10px}
.kick{font-size:11px;letter-spacing:.14em;color:var(--pri);font-weight:700}
h2{margin:0;font-size:22px;font-weight:800}h3{margin:0;font-size:16px;font-weight:700}p{margin:0}
.mute{color:var(--mute);font-size:13px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.grow{flex:1}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;min-width:0}
.tabs{display:flex;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:4px;gap:2px}
.tabs button{flex:1;border:0;background:none;color:var(--mute);font-weight:700;padding:9px;border-radius:999px}
.tabs button.on{background:var(--pri);color:var(--pri-fg)}
.field{width:100%;min-width:0;border:1px solid var(--line);background:var(--soft);border-radius:11px;padding:10px 12px;font-size:16px}
.field:focus{outline:2px solid var(--pri);outline-offset:0}
.btn{border:1px solid var(--line);background:var(--soft);border-radius:12px;padding:0 14px;min-height:44px;font-weight:800;font-size:14px}
.btn.pri{background:var(--pri);border-color:var(--pri);color:var(--pri-fg)}
.btn.ok{background:var(--ok);border-color:var(--ok);color:#06150c}
.btn.dg{color:#ff8a80;border-color:#6b2420}
.btn:disabled{opacity:.5;cursor:default}
.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}
.it{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px}
.it:hover{border-color:#4a4330}
.pill{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap}
.p-ok{background:var(--ok-bg);color:#8ee0ad}.p-ng{background:var(--ng-bg);color:#ff9a92}.p-wt{background:var(--wt-bg);color:#f3cf5a}.p-na{background:var(--soft);color:var(--mute)}
.bar{height:7px;border-radius:6px;background:var(--soft);overflow:hidden}.bar i{display:block;height:100%;background:var(--pri)}
.bar.done i{background:var(--ok)}
.empty{text-align:center;padding:36px 12px;color:var(--mute)}
.notice{padding:10px 13px;border-radius:12px;background:var(--wt-bg);border:1px solid #5a4a14;font-size:14px}
.notice.err{background:var(--ng-bg);border-color:#6b2420}
.notice.ok{background:var(--ok-bg);border-color:#1f5a37}
.ed{position:fixed;inset:0;z-index:50;background:var(--bg);overflow:auto;-webkit-overflow-scrolling:touch}
.ed .in{max-width:860px;margin:0 auto;padding:14px 14px calc(170px + var(--nav,0px));display:flex;flex-direction:column;gap:10px}
.top{display:flex;gap:10px;align-items:flex-start;justify-content:space-between}
.q{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;padding:9px 0;border-top:1px solid var(--line)}
.q:first-of-type{border-top:0}
.q .lb{font-size:14.5px}.q .lb small{display:block;color:var(--mute);font-size:12px}
.seg{display:flex;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.seg button{border:0;background:var(--soft);padding:8px 12px;font-size:13px;font-weight:800;color:var(--mute);min-width:52px}
.seg button+button{border-left:1px solid var(--line)}
.seg button.on.v-ok{background:var(--ok);color:#06150c}.seg button.on.v-ng{background:var(--ng);color:#fff}.seg button.on.v-na{background:#4a463c;color:#fff}
.note{grid-column:1/-1}
.mini{display:flex;gap:8px;align-items:center;grid-column:1/-1}.mini .field{padding:8px 10px;font-size:15px}
.g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
label.f{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--mute)}
.ph{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.slot{all:unset;cursor:pointer;position:relative;aspect-ratio:4/3;border-radius:12px;border:1.5px dashed #4a4330;background:var(--soft);display:flex;align-items:center;justify-content:center;text-align:center;font-size:13px;font-weight:700;color:var(--mute);overflow:hidden}
.slot.has{border-style:solid;border-color:var(--ok)}
.slot img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.slot span{position:relative;background:rgba(0,0,0,.55);color:#fff;padding:3px 8px;border-radius:8px}
.sig{width:100%;height:190px;border-radius:12px;background:#fff;touch-action:none;display:block}
.foot{position:fixed;left:10px;right:10px;bottom:calc(10px + var(--nav,env(safe-area-inset-bottom)));z-index:51;max-width:860px;margin:0 auto;background:rgba(21,20,18,.97);border:1px solid #4a4330;border-radius:18px;padding:10px;box-shadow:0 10px 30px rgba(0,0,0,.6)}
.foot .in2{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.foot .btn{flex:1 1 0;min-height:48px;white-space:nowrap}
.foot .miss{flex:1 1 100%;text-align:center}
.miss{font-size:12.5px;color:#f3cf5a}
.toast{position:fixed;left:50%;bottom:calc(125px + var(--nav,0px));transform:translateX(-50%);z-index:60;background:#222;border:1px solid var(--line);padding:10px 16px;border-radius:12px;font-size:14px;max-width:90vw}
`;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = d => { if (!d) return "-"; const x = new Date(d); return isNaN(x) ? "-" : x.toLocaleDateString("ms-MY", { day: "numeric", month: "short", year: "numeric" }); };
const carName = r => [r.vehicle?.make, r.vehicle?.model].filter(Boolean).join(" ").toUpperCase();
const waNum = p => { let d = String(p || "").replace(/\D/g, ""); if (d.startsWith("0")) d = "6" + d; else if (d && !d.startsWith("6")) d = "60" + d; return d; };

// Isi automatik bahagian dokumen daripada data jualan / DO, hanya jika item belum ditanda.
export function autoItems(r, items = {}) {
  const out = { ...items }; const docs = (r.do?.docs || []).map(x => String(x).toLowerCase());
  const set = (k, v, src) => { if (!out[k] || !out[k].v) out[k] = { v, auto: src }; };
  if (r.sale_status === "sold") set("bayar", "ok", "Status jualan: Terjual");
  if (docs.includes("geran")) set("geran", "ok", "Ditanda dalam DO");
  if (docs.includes("insurans")) set("insurans", "ok", "Ditanda dalam DO");
  return out;
}
export function progress(r, items) {
  const req = requiredKeys(r); const done = req.filter(k => items?.[k]?.v === "ok").length;
  return { done, total: req.length };
}
// Senarai perkara yang masih kurang sebelum boleh tanda Diserahkan (sama seperti semakan pelayan).
export function missing(r, st) {
  const out = [];
  if (!r.sale_id) out.push("Rekod jualan (buat jualan di menu Jualan dahulu)");
  for (const k of requiredKeys(r)) if (st.items?.[k]?.v !== "ok") out.push(ALL.find(i => i.k === k).t);
  if ([0, 1, 2, 3].filter(i => st.photos?.[i]).length < 4) out.push("4 foto kereta");
  if (!st.video) out.push("Video keseluruhan kereta");
  if (!/^\d+$/.test(String(st.info?.odometer || ""))) out.push("Bacaan odometer");
  if (!/^\d+(\.\d+)?$/.test(String(st.info?.aircond_temp || "").replace(",", "."))) out.push("Suhu aircond");
  return out;
}
async function shrink(file, max = 1600, q = 0.8) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Gambar tidak dapat dibaca")); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(res => c.toBlob(res, "image/jpeg", q)); if (!b) throw new Error("Gagal memproses gambar"); return b;
  } finally { URL.revokeObjectURL(url); }
}
function drawStrokes(cv, strokes) {
  const x = cv.getContext("2d"), w = cv.width, h = cv.height; x.clearRect(0, 0, w, h); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
  x.strokeStyle = "#111"; x.lineWidth = Math.max(2, w / 260); x.lineCap = "round"; x.lineJoin = "round";
  for (const s of strokes || []) { if (!Array.isArray(s) || !s.length) continue; x.beginPath(); s.forEach(([a, b], i) => i ? x.lineTo(a * w, b * h) : x.moveTo(a * w, b * h)); if (s.length === 1) x.lineTo(s[0][0] * w + 0.5, s[0][1] * h); x.stroke(); }
}

export function mountSerahan(host, { client, profile } = {}) {
  if (!host || !client) return;
  const role = profile?.role;
  if (!["owner", "operations", "sales_advisor"].includes(role) || (role !== "owner" && profile?.permissions?.serahan === false)) { host.textContent = "Akses modul ini tidak dibenarkan. Minta owner hidupkan Semakan Serahan untuk akaun anda di halaman Staff."; return; } // V229: ikut suis ON/OFF di Staff
  const root = host.shadowRoot || host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${CSS}</style><div class="wrap" id="app"></div><div id="edh"></div>`;
  const $ = s => root.querySelector(s);
  // V252: bar Simpan draf / Tanda Diserahkan terapung di atas menu bawah (menu bawah menutup bar sebelum ini)
  const nav = document.querySelector("#ada-cloud-gate .cloud-bottom");
  const fitNav = () => { const h = nav ? nav.offsetHeight : 0; if (h) host.style.setProperty("--nav", h + "px"); else host.style.removeProperty("--nav"); };
  fitNav(); host._navObs?.disconnect();
  if (nav && window.ResizeObserver) { host._navObs = new ResizeObserver(() => host.isConnected ? fitNav() : host._navObs.disconnect()); host._navObs.observe(nav); }
  const myName = String(profile?.full_name || profile?.name || "Anda").trim() || "Anda";
  let rows = [], tab = "belum", qtext = "", days = 14, cur = null, st = null, urls = {}, busy = false, dirty = false;
  const toast = t => { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; root.appendChild(d); setTimeout(() => d.remove(), 2800); };

  async function load() {
    $("#app").innerHTML = shell(`<div class="empty">Memuatkan…</div>`);
    const { data, error } = await client.rpc("serahan_list", { p_days: days });
    if (error) { $("#app").innerHTML = shell(`<div class="notice err">Gagal memuatkan: ${esc(error.message)}</div>`); return; }
    rows = (Array.isArray(data) ? data : []).map(r => ({ ...r, key: r.sale_id || "v:" + (r.vehicle?.id || "") })); drawList();
  }
  function shell(body) {
    return `<div class="row"><div class="grow"><p class="kick">OPERASI</p><h2>Semakan Serahan</h2><p class="mute">Semakan akhir sebelum kereta diserahkan kepada pelanggan.</p></div></div>
      <div class="tabs"><button data-tab="belum" class="${tab === "belum" ? "on" : ""}">Belum serah</button><button data-tab="siap" class="${tab === "siap" ? "on" : ""}">Diserahkan</button></div>
      <div class="row"><input class="field grow" id="q" placeholder="Cari plat, model atau pelanggan" value="${esc(qtext)}" style="flex:1 1 220px">
      <select class="field" id="days" style="flex:0 0 auto;width:auto"><option value="14" ${days === 14 ? "selected" : ""}>Jualan 14 hari</option><option value="60" ${days === 60 ? "selected" : ""}>Jualan 60 hari</option><option value="365" ${days === 365 ? "selected" : ""}>Jualan 1 tahun</option></select></div>
      <div id="body">${body}</div>`;
  }
  function drawList() {
    const t = qtext.trim().toLowerCase();
    const vis = rows.filter(r => (tab === "siap") === (r.check?.status === "diserahkan"))
      .filter(r => !t || [r.vehicle?.plate, r.vehicle?.make, r.vehicle?.model, r.customer?.name].join(" ").toLowerCase().includes(t));
    const body = vis.length ? `<div class="list">${vis.map(r => {
      const items = autoItems(r, r.check?.items || {}); const p = progress(r, items); const done = r.check?.status === "diserahkan";
      const pill = done ? `<span class="pill p-ok">✓ Diserahkan ${esc(fmtDate(r.check.delivered_at))}</span>` : r.check ? `<span class="pill p-wt">Draf · ${p.done}/${p.total}</span>` : `<span class="pill p-na">Belum mula</span>`;
      const rs = r.sale_status === "reserved" ? `<span class="pill p-wt">Reserved</span>` : r.sale_status === "tempahan" ? `<span class="pill p-wt">Tempahan</span>` : "";
      return `<button class="it" data-id="${esc(r.key)}"><div class="row"><b class="grow">${esc(carName(r))}</b>${rs}${pill}</div>
        <div class="mute">${esc(r.vehicle?.plate || "")} · ${esc(r.customer?.name || (r.sale_status === "tempahan" ? "Belum ada jualan" : "Pelanggan"))} · ${r.sale_status === "tempahan" ? "Ditempah" : r.sale_status === "reserved" ? "Reserved" : "Terjual"} ${esc(fmtDate(r.sold_at))}${r.loan_lender ? " · Loan " + esc(r.loan_lender) : r.price_type === "cash" ? " · Cash" : ""}</div>${r.check?.checked_by_name ? `<div class="mute">👤 Disemak oleh ${esc(r.check.checked_by_name)}</div>` : ""}
        <div class="bar ${done ? "done" : ""}"><i style="width:${done ? 100 : Math.round(p.done / p.total * 100)}%"></i></div></button>`;
    }).join("")}</div>` : `<div class="empty">${tab === "siap" ? "Belum ada kereta yang diserahkan dalam 120 hari lalu." : `Tiada kereta tempahan, Reserved atau jualan ${days === 365 ? "1 tahun" : days + " hari"} lalu yang menunggu serahan.`}</div>`;
    $("#app").innerHTML = shell(body);
  }
  root.addEventListener("click", e => {
    const tb = e.target.closest("[data-tab]"); if (tb) { tab = tb.dataset.tab; drawList(); return; }
    const it = e.target.closest(".it"); if (it) { open(it.dataset.id); }
  });
  root.addEventListener("input", e => { if (e.target.id === "q") { qtext = e.target.value; const pos = e.target.selectionStart; drawList(); const q = $("#q"); q.focus(); try { q.setSelectionRange(pos, pos); } catch (_) {} } });
  root.addEventListener("change", e => { if (e.target.id === "days") { days = Number(e.target.value) || 14; load(); } });

  // ---------- Borang semakan ----------
  function open(id) {
    cur = rows.find(r => r.key === id); if (!cur) return;
    const c = cur.check || {};
    st = { id: c.id || null, status: c.status || "draf", items: autoItems(cur, c.items || {}), info: { ...(c.info || {}) }, photos: Array.isArray(c.photos) ? [...c.photos] : [], video: c.video || "", customer_photo: c.customer_photo || "", customer_signature: c.customer_signature || null, share_token: c.share_token || null, delivered_at: c.delivered_at, checked_by_name: c.checked_by_name };
    if (!st.info.odometer && /^\d+$/.test(String(cur.do?.mileage || ""))) st.info.odometer = String(cur.do.mileage);
    if (!st.info.keys && cur.do?.keys) st.info.keys = String(cur.do.keys);
    dirty = false; urls = {}; drawEd(); loadPhotos();
  }
  const locked = () => st.status === "diserahkan";
  async function loadPhotos() {
    const paths = [...st.photos].filter(p => p && !urls[p]);
    if (!paths.length && !(st.video && !urls[st.video])) return;
    if (!paths.length) { const v = await client.storage.from(VIDEO_BUCKET).createSignedUrl(st.video, 3600); if (v?.data?.signedUrl) urls[st.video] = v.data.signedUrl; if (cur) drawEd(); return; }
    const { data } = await client.storage.from(BUCKET).createSignedUrls(paths, 3600);
    (data || []).forEach(d => { if (d.signedUrl) urls[d.path] = d.signedUrl; });
    if (st.video && !urls[st.video]) { const v = await client.storage.from(VIDEO_BUCKET).createSignedUrl(st.video, 3600); if (v?.data?.signedUrl) urls[st.video] = v.data.signedUrl; }
    if (cur) drawEd();
  }
  function segFor(item) {
    const v = st.items[item.k]?.v || ""; const opts = item.optional ? [["ok", "OK"], ["ng", "Rosak"], ["na", "T/B"]] : [["ok", "OK"], ["ng", "Rosak"]];
    return `<div class="seg" role="group" aria-label="${esc(item.t)}">${opts.map(([k, l]) => `<button type="button" class="v-${k} ${v === k ? "on" : ""}" data-set="${item.k}" data-v="${k}" ${locked() ? "disabled" : ""}>${l}</button>`).join("")}</div>`;
  }
  function itemRow(item) {
    if (item.aeon && !isAeon(cur)) return "";
    const s = st.items[item.k] || {};
    let extra = "";
    if (item.count) extra = `<div class="mini"><span class="mute">Bilangan kunci</span><input class="field" style="max-width:110px" inputmode="numeric" data-info="keys" value="${esc(st.info.keys || "")}" ${locked() ? "disabled" : ""}></div>`;
    if (item.temp) extra = `<div class="mini"><span class="mute">Suhu angin aircond (°C)</span><input class="field" style="max-width:110px" inputmode="decimal" placeholder="cth 8" data-info="aircond_temp" value="${esc(st.info.aircond_temp || "")}" ${locked() ? "disabled" : ""}></div>`;
    if (item.service) extra = `<div class="mini" style="flex-wrap:wrap"><input class="field" style="flex:1 1 150px" inputmode="numeric" placeholder="Servis seterusnya (km)" data-info="next_km" value="${esc(st.info.next_km || "")}" ${locked() ? "disabled" : ""}><input class="field" style="flex:1 1 150px" type="date" data-info="next_date" value="${esc(st.info.next_date || "")}" ${locked() ? "disabled" : ""}></div>`;
    const note = s.v === "ng" ? `<input class="field note" placeholder="Nyatakan masalah (wajib)" data-note="${item.k}" value="${esc(s.note || "")}" ${locked() ? "disabled" : ""}>` : "";
    const hint = item.k === "bayar" && cur.sale_status !== "sold" && s.v !== "ok" ? `<small style="color:#f3cf5a">${cur.sale_status === "tempahan" ? "Kereta ini ditempah tanpa rekod jualan." : "Jualan masih Reserved."} Pastikan baki dibayar penuh atau loan diluluskan sebelum tanda OK.</small>` : "";
    return `<div class="q"><div class="lb">${esc(item.t)}${hint}${item.optional ? ` <span class="mute">(tidak wajib)</span>` : ""}${s.auto && s.v === "ok" ? `<small>Auto: ${esc(s.auto)}</small>` : ""}</div>${segFor(item)}${extra}${note}</div>`;
  }
  function drawEd() {
    if (!cur) { $("#edh").innerHTML = ""; return; }
    const p = progress(cur, st.items); const miss = missing(cur, st); const done = locked();
    const slot = (key, label, path) => `<button type="button" class="slot ${path ? "has" : ""}" data-photo="${key}" ${done ? "disabled" : ""}>${path && urls[path] ? `<img src="${esc(urls[path])}" alt="">` : ""}<span>${path ? "✓ " : "+ "}${esc(label)}</span></button>`;
    $("#edh").innerHTML = `<div class="ed"><div class="in">
      <div class="top"><div><p class="kick">SEMAKAN SERAHAN</p><h2>${esc(carName(cur))}</h2>
        <p class="mute">${esc(cur.vehicle?.plate || "")} · ${esc(cur.customer?.name || (cur.sale_status === "tempahan" ? "Belum ada jualan" : "Pelanggan"))} · ${cur.loan_lender ? "Loan " + esc(cur.loan_lender) + " · " : cur.price_type === "cash" ? "Cash · " : ""}${cur.sale_status === "tempahan" ? "Ditempah" : cur.sale_status === "reserved" ? "Reserved" : "Terjual"} ${esc(fmtDate(cur.sold_at))}</p>
        <p class="mute" style="margin-top:4px">👤 Disemak oleh: <b style="color:var(--fg)">${esc(st.checked_by_name || myName)}</b>${st.checked_by_name && st.checked_by_name !== myName && !done ? ` · simpan sekarang akan ditukar kepada ${esc(myName)}` : ""}</p></div>
        <button type="button" class="btn" id="close">Tutup</button></div>
      ${!cur.sale_id ? `<div class="notice">Kereta ini ditempah tanpa rekod jualan. Semakan boleh dimulakan sekarang, dan akan bersambung sendiri ke jualan bila jualan dibuat di menu Jualan. <b>Tanda Diserahkan</b> hanya boleh selepas ada jualan.</div>` : ""}
      ${done ? `<div class="notice ok">✓ Diserahkan pada ${esc(fmtDate(st.delivered_at))}${st.checked_by_name ? " oleh " + esc(st.checked_by_name) : ""}.</div>` : ""}
      <div class="card"><div class="row"><b class="grow">${p.done} / ${p.total} item wajib lulus</b></div><div class="bar ${done ? "done" : ""}"><i style="width:${done ? 100 : Math.round(p.done / p.total * 100)}%"></i></div></div>
      ${SECTIONS.map((s, i) => `<div class="card"><h3>${i + 1}. ${esc(s.t)}</h3><div>${s.items.map(itemRow).join("")}</div></div>`).join("")}
      <div class="card"><h3>${SECTIONS.length + 1}. Bacaan dan foto</h3>
        <div class="g2"><label class="f">Odometer semasa serah (km)<input class="field" inputmode="numeric" data-info="odometer" value="${esc(st.info.odometer || "")}" ${done ? "disabled" : ""}></label></div>
        <p class="mute">Foto kereta (4 penjuru)</p>
        <div class="ph">${PHOTO_SLOTS.map(([k, l], i) => slot("car:" + i, l, st.photos[i])).join("")}</div>
        <input type="file" accept="image/*" id="file" hidden>
        <p class="mute">Video keseluruhan kereta (luar dan dalam, cadangan 30 hingga 60 saat). Video lebih ${VIDEO_TARGET_MB} MB dikecilkan secara automatik.</p>
        ${st.video && urls[st.video] ? `<video src="${esc(urls[st.video])}" controls playsinline preload="metadata" style="width:100%;max-height:360px;border-radius:12px;background:#000"></video>` : ""}
        ${done ? (st.video ? "" : `<p class="mute">Tiada video.</p>`) : `<div class="row"><button type="button" class="btn ${st.video ? "" : "pri"}" id="vidbtn">${st.video ? "↻ Tukar video" : "🎥 Rakam / pilih video"}</button>${st.video ? `<span class="pill p-ok">✓ Video disimpan</span>` : ""}<span class="mute" id="vidst"></span></div>`}
        <input type="file" accept="video/*" id="vfile" hidden></div>
      <div class="card"><h3>Nota</h3><textarea class="field" rows="3" data-info="notes" placeholder="Nota tambahan untuk pelanggan" ${done ? "disabled" : ""}>${esc(st.info.notes || "")}</textarea></div>
    </div></div>
    <div class="foot"><div class="in2">
      ${done ? `<button type="button" class="btn pri" id="wa">💬 Hantar laporan ke WhatsApp</button>${role === "owner" ? `<button type="button" class="btn dg" id="reopen">Buka semula</button>` : ""}`
        : `<button type="button" class="btn" id="save">Simpan draf</button><button type="button" class="btn ok" id="deliver">✓ Tanda Diserahkan</button>
           ${miss.length ? `<span class="miss">Belum lengkap: ${esc(miss.slice(0, 4).join(", "))}${miss.length > 4 ? ` dan ${miss.length - 4} lagi` : ""}</span>` : `<span class="miss" style="color:#8ee0ad">Semua lengkap. Sedia untuk diserahkan.</span>`}`}
    </div></div>`;
  }
  function bindPad(cv) {
    let drawing = null;
    const pt = e => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
    cv.addEventListener("pointerdown", e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); drawing = [pt(e)]; st.customer_signature = [...(st.customer_signature || []), drawing]; dirty = true; drawStrokes(cv, st.customer_signature); });
    cv.addEventListener("pointermove", e => { if (!drawing) return; drawing.push(pt(e)); drawStrokes(cv, st.customer_signature); });
    const end = () => { if (drawing) { drawing = null; const m = $(".miss"); if (m) refreshFoot(); } };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  }
  function refreshFoot() { const y = $(".ed")?.scrollTop || 0; drawEd(); const ed = $(".ed"); if (ed) ed.scrollTop = y; }
  let photoTarget = null;
  $("#edh").addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b || busy) return;
    if (b.id === "close") { if (dirty && !locked()) await save("draf", true); cur = null; st = null; drawEd(); load(); return; }
    if (b.dataset.set) {
      const k = b.dataset.set, v = b.dataset.v; const prev = st.items[k] || {};
      st.items[k] = prev.v === v ? {} : { ...prev, v, auto: undefined };
      if (st.items[k].v !== "ng") delete st.items[k].note;
      dirty = true; refreshFoot(); return;
    }
    if (b.dataset.photo) { photoTarget = b.dataset.photo; $("#file").click(); return; }
    if (b.id === "vidbtn") { $("#vfile").click(); return; }
    if (b.id === "save") { await save("draf"); return; }
    if (b.id === "deliver") {
      const miss = missing(cur, st); const bad = Object.entries(st.items).filter(([, s]) => s?.v === "ng" && !String(s.note || "").trim());
      if (bad.length) { toast("Isi nota untuk setiap item Rosak."); return; }
      if (miss.length) { toast("Belum lengkap: " + miss.join(", ")); return; }
      await save("diserahkan"); return;
    }
    if (b.id === "wa") { sendWa(); return; }
    if (b.id === "reopen") { if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "Pasti buka semula?"; setTimeout(() => { if (b.isConnected) { b.dataset.armed = ""; b.textContent = "Buka semula"; } }, 4000); return; } await save("draf"); }
  });
  $("#edh").addEventListener("input", e => {
    const t = e.target; if (!st) return;
    if (t.dataset.info) {
      let v = t.value; if (["keys", "odometer", "next_km"].includes(t.dataset.info)) { v = v.replace(/\D/g, ""); if (v !== t.value) t.value = v; } if (t.dataset.info === "aircond_temp") { v = v.replace(",", ".").replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 5); if (v !== t.value) t.value = v; }
      st.info[t.dataset.info] = v; dirty = true;
      if (t.dataset.info === "next_km" || t.dataset.info === "next_date") { const has = st.info.next_km || st.info.next_date; const cur2 = st.items.servis_next?.v; if (has && !cur2) st.items.servis_next = { v: "ok", auto: "Km / tarikh diisi" }; if (!has && st.items.servis_next?.auto) st.items.servis_next = {}; }
      updateFootOnly(); return;
    }
    if (t.dataset.note) { st.items[t.dataset.note] = { ...(st.items[t.dataset.note] || {}), note: t.value.slice(0, 200) }; dirty = true; }
  });
  $("#edh").addEventListener("change", e => { if (e.target.dataset?.info === "next_km" || e.target.dataset?.info === "next_date") refreshFoot(); });
  function updateFootOnly() { const m = $(".miss"); if (!m || locked()) return; const miss = missing(cur, st); m.textContent = miss.length ? "Belum lengkap: " + miss.slice(0, 4).join(", ") + (miss.length > 4 ? ` dan ${miss.length - 4} lagi` : "") : "Semua lengkap. Sedia untuk diserahkan."; m.style.color = miss.length ? "" : "#8ee0ad"; }
  $("#edh").addEventListener("change", async e => {
    if (e.target.id !== "file") return; const f = e.target.files?.[0]; e.target.value = ""; if (!f || !photoTarget || !cur) return;
    busy = true; toast("Memuat naik foto…");
    try {
      const blob = await shrink(f); const slot = photoTarget.replace(":", "-");
      const path = `serahan/${cur.sale_id || "v-" + cur.vehicle?.id}/${slot}-${Date.now()}.jpg`;
      const up = await client.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false }); if (up.error) throw up.error;
      urls[path] = URL.createObjectURL(blob);
      if (photoTarget === "cust") st.customer_photo = path; else { const i = Number(photoTarget.split(":")[1]); st.photos[i] = path; }
      dirty = true; await save("draf", true); toast("Foto disimpan.");
    } catch (err) { toast("Gagal muat naik: " + (err?.message || err)); }
    finally { busy = false; refreshFoot(); }
  });
  $("#edh").addEventListener("change", async e => {
    if (e.target.id !== "vfile") return; const f = e.target.files?.[0]; e.target.value = ""; if (!f || !cur) return;
    if (!/^video\//.test(f.type || "video/")) { toast("Fail ini bukan video."); return; }
    if (f.size > VIDEO_SOURCE_MAX_MB * 1048576) { toast(`Video terlalu besar (${Math.round(f.size / 1048576)} MB). Rakam lebih pendek.`); return; }
    busy = true; const vs = $("#vidst"); const vb = $("#vidbtn"); if (vb) vb.disabled = true;
    const setSt = t => { const el = $("#vidst"); if (el) el.textContent = t; };
    let file = f;
    if (f.size > VIDEO_TARGET_MB * 1048576) {
      setSt(`Mengecilkan video ${Math.round(f.size / 1048576)} MB… 0%. Biar skrin terbuka.`);
      try {
        const small = await compressVideo(f, r => setSt(`Mengecilkan video ${Math.round(f.size / 1048576)} MB… ${Math.round(r * 100)}%. Biar skrin terbuka.`));
        if (small.size < f.size) file = small;
      } catch (err) { console.warn("compressVideo", err); if (f.size <= VIDEO_MAX_MB * 1048576) toast("Video tidak dapat dikecilkan pada telefon ini. Video asal dimuat naik."); }
      if (file.size > VIDEO_MAX_MB * 1048576) { toast(`Video tidak dapat dikecilkan bawah ${VIDEO_MAX_MB} MB. Rakam video lebih pendek.`); busy = false; refreshFoot(); return; }
    }
    setSt(`Memuat naik video ${(file.size / 1048576).toFixed(1)} MB… jangan tutup halaman.`);
    try {
      const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "mp4";
      const path = `${cur.sale_id || "v-" + cur.vehicle?.id}/video-${Date.now()}.${ext}`;
      const up = await client.storage.from(VIDEO_BUCKET).upload(path, file, { contentType: file.type || "video/mp4", upsert: false }); if (up.error) throw up.error;
      const old = st.video; st.video = path; urls[path] = URL.createObjectURL(file); dirty = true;
      await save("draf", true);
      if (old && old !== path) client.storage.from(VIDEO_BUCKET).remove([old]).catch(() => {});
      toast(file !== f ? `Video dikecilkan ${Math.round(f.size / 1048576)} MB → ${(file.size / 1048576).toFixed(1)} MB dan disimpan.` : "Video disimpan.");
    } catch (err) { toast("Gagal muat naik video: " + (err?.message || err)); }
    finally { busy = false; refreshFoot(); }
  });
  async function save(status, quiet) {
    busy = true;
    const items = {}; for (const [k, s] of Object.entries(st.items)) if (s && s.v) items[k] = { v: s.v, ...(s.note ? { note: String(s.note).trim() } : {}), ...(s.auto ? { auto: s.auto } : {}) };
    const photos = [0, 1, 2, 3].map(i => st.photos[i] || null);
    const payload = { sale_id: cur.sale_id || null, vehicle_id: cur.vehicle?.id || null, items, info: st.info, photos, video: st.video || null, status };
    if (st.id && !cur.sale_id) delete payload.sale_id; // jangan putuskan sambungan jika jualan baru dibuat ketika borang terbuka
    try {
      const q = st.id ? client.from("delivery_checks").update(payload).eq("id", st.id) : client.from("delivery_checks").insert(payload);
      const { data, error } = await q.select("*").single(); if (error) throw error;
      st.id = data.id; st.status = data.status; st.share_token = data.share_token; st.delivered_at = data.delivered_at; st.checked_by_name = data.checked_by_name; dirty = false;
      cur.check = data; if (data.sale_id && !cur.sale_id) cur.sale_id = data.sale_id; const i = rows.findIndex(r => r.key === cur.key); if (i >= 0) rows[i] = cur;
      if (!quiet) toast(status === "diserahkan" ? "Kereta ditanda Diserahkan." : "Draf disimpan.");
      refreshFoot();
    } catch (err) { toast("Gagal simpan: " + (err?.message || err)); }
    finally { busy = false; }
  }
  function sendWa() {
    if (!st.share_token) { toast("Simpan dahulu."); return; }
    const link = `${location.origin}/serahan-laporan.html?t=${st.share_token}`;
    const nm = (cur.customer?.name || "").split(" ")[0];
    const svc = [st.info.next_km ? Number(st.info.next_km).toLocaleString("en-MY") + " km" : "", st.info.next_date ? fmtDate(st.info.next_date) : ""].filter(Boolean).join(" atau ");
    const msg = `Assalamualaikum ${nm}, terima kasih kerana membeli kereta di Abe Din Auto 🚗\n\nKereta ${carName(cur)} (${cur.vehicle?.plate || ""}) telah disemak dan diserahkan pada ${fmtDate(st.delivered_at)}.${svc ? `\n🔧 Servis seterusnya: ${svc}` : ""}\n\n📋 Laporan semakan serahan:\n${link}\n\nSemoga dipermudahkan urusan. Hubungi kami di 011-5636 6925 jika ada sebarang pertanyaan.`;
    const to = waNum(cur.customer?.phone);
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  }
  load();
}
