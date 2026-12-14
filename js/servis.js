// Abe Din Auto – modul Servis Kenderaan (V176). Kerja servis + invois + resit bayaran + servis seterusnya.
// Dimuat oleh app.html melalui import("./js/servis.js"). Jadual: service_jobs (lihat V176_SERVIS_KENDERAAN.sql).
// Owner, Operations dan Sales Advisor boleh urus; padam hanya Owner. UI dalam Shadow DOM; dokumen dalam iframe putih (cetak / simpan PDF).
const CSS = `
:host{display:block;--bg:#0a0a09;--card:#151412;--fg:#f4efe2;--mute:#a69f8c;--line:#2e2a20;--soft:#1e1c17;
  --y:#f5c400;--y-ink:#ffd84d;--red:#3a1513;--red-ink:#ffaaa4;--ok:#3fae6b;--blue:#5aa9ff;
  --f:Inter,-apple-system,"Segoe UI",system-ui,sans-serif;color-scheme:dark;color:var(--fg);font:15px/1.45 var(--f)}
*{box-sizing:border-box}
.shell{color:var(--fg);font:15px/1.45 var(--f)}
button,input,select,textarea{font:inherit;color:inherit}
h2{margin:0;font-size:20px;font-weight:800}
.kick{font-size:11px;letter-spacing:.14em;color:var(--y);font-weight:700;text-transform:uppercase}
.mute{color:var(--mute);font-size:13px}
.head{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-bottom:14px;flex-wrap:wrap}
.btn{border:1px solid var(--line);background:var(--soft);border-radius:12px;padding:10px 14px;font-weight:800;font-size:14px;cursor:pointer;min-height:42px}
.btn.pri{background:var(--y);border-color:var(--y);color:#0b0b0b}
.btn.bad{background:var(--red);border-color:#6b2420;color:var(--red-ink)}
.btn.sm{min-height:34px;padding:6px 11px;font-size:13px}
.btn.wa{background:#12301f;border-color:#1f6b3d;color:#7ee2a3}
.btn:disabled{opacity:.55}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
.kpi{padding:12px;border:1px solid var(--line);border-radius:14px;background:linear-gradient(150deg,#1b1a16,#13120f)}
.kpi b{display:block;font-size:21px;line-height:1.15}.kpi small{color:var(--mute);font-size:12px}
.kpi.warn b{color:#ffb86b}.kpi.ok b{color:#89d6a3}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.bar input{flex:1 1 200px}
input,select,textarea{background:#0e0d0b;border:1px solid var(--line);border-radius:10px;padding:10px 12px;width:100%;min-height:42px;outline:none}
input:focus,select:focus,textarea:focus{border-color:var(--y)}
textarea{min-height:76px;resize:vertical}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.chip{border:1px solid var(--line);background:var(--soft);border-radius:99px;padding:6px 13px;font-size:13px;font-weight:700;cursor:pointer}
.chip.on{background:var(--y);border-color:var(--y);color:#0b0b0b}
.row{display:grid;grid-template-columns:1fr auto;gap:6px 12px;padding:13px;border:1px solid var(--line);border-radius:14px;background:var(--card);margin-bottom:9px;cursor:pointer}
.row:active{transform:scale(.99)}
.row .pl{font-weight:900;letter-spacing:.05em;font-size:16px}
.row .nm{color:var(--mute);font-size:13px}
.row .am{text-align:right;font-weight:900}
.row .sub{grid-column:1/-1;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.bd{font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:99px;border:1px solid var(--line);background:var(--soft);color:var(--mute)}
.bd.proses{background:#2a2208;border-color:#6d5a15;color:#ffd84d}
.bd.siap{background:#10261a;border-color:#1f6b3d;color:#7ee2a3}
.bd.diambil{background:#101c2c;border-color:#27507f;color:#8cc4ff}
.bd.batal{background:var(--red);border-color:#6b2420;color:var(--red-ink)}
.bd.hutang{background:#33170f;border-color:#7a3a1f;color:#ffb48a}
.bd.lunas{background:#10261a;border-color:#1f6b3d;color:#7ee2a3}
.bd.next{background:#1a1730;border-color:#443a82;color:#b9adff}
.ov{display:none;position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.78);overflow:auto;-webkit-overflow-scrolling:touch}
.ov.show{display:block}
.sheet{max-width:860px;margin:0 auto;min-height:100%;background:var(--bg);padding:14px 14px 110px}
.sec{border:1px solid var(--line);border-radius:16px;background:var(--card);padding:14px;margin-bottom:12px}
.sec>h3{margin:0 0 10px;font-size:12.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--y)}
.g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.g3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}
@media(max-width:560px){.g3{grid-template-columns:1fr 1fr}}
label.f{display:block;font-size:12.5px;color:var(--mute);font-weight:700}
label.f>input,label.f>select,label.f>textarea{margin-top:4px;color:var(--fg);font-weight:500}
.ln{display:grid;grid-template-columns:78px 1fr 58px 84px 34px;gap:6px;margin-bottom:8px;align-items:center}
.ln.lab{grid-template-columns:1fr 100px 34px}
.ln.pay{grid-template-columns:150px 110px 1fr 34px}
.ln .x{min-height:42px;padding:0;border-radius:10px;border:1px solid #6b2420;background:var(--red);color:var(--red-ink);font-weight:900}
.ln input{padding:9px 8px;min-width:0}
.lnh{display:grid;grid-template-columns:78px 1fr 58px 84px 34px;gap:6px;font-size:11px;color:var(--mute);font-weight:700;margin-bottom:4px}
@media(max-width:560px){.ln,.lnh{grid-template-columns:60px 1fr 46px 70px 32px}.ln.pay{grid-template-columns:1.15fr .8fr 1fr 32px}}
.tot{display:grid;gap:5px;margin-top:10px;font-size:14px}
.tot div{display:flex;justify-content:space-between}
.tot .big{font-size:18px;font-weight:900;border-top:1px dashed var(--line);padding-top:7px}
.tot .baki b{color:#ffb48a}.tot .baki.ok b{color:#7ee2a3}
.foot{position:fixed;left:0;right:0;bottom:0;z-index:2;background:rgba(10,10,9,.96);border-top:1px solid var(--line);padding:10px 14px calc(10px + env(safe-area-inset-bottom))}
.foot .in{max-width:860px;margin:0 auto;display:flex;gap:8px;flex-wrap:wrap}
.foot .btn{flex:1 1 auto}
.quick{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#222;color:#fff;padding:10px 16px;border-radius:12px;z-index:2147483600;display:none;font-weight:700;max-width:90vw}
.toast.show{display:block}
.docbar{position:sticky;top:0;z-index:3;display:flex;gap:8px;flex-wrap:wrap;background:#0a0a09;padding:10px 14px;border-bottom:1px solid var(--line)}
iframe.doc{display:block;width:100%;max-width:860px;height:calc(100vh - 62px);margin:0 auto;border:0;background:#fff}
.empty{padding:30px 10px;text-align:center;color:var(--mute)}
`;

export const COMPANY = {
  name: "ABE DIN AUTO",
  reg: "202603102643 (003842956-V)",
  addr: "926-D, Kg Kenali, Kubang Kerian, 16150 Kota Bharu, Kelantan",
  tel: "011-5636 6925",
  logo: "/assets/embedded-300045c966fa.png",
  qr: "/duitnow-qr-abedin.jpg",
};
const METHODS = ["Tunai", "QR Pay", "Online Transfer", "Kad", "Cek"];
const STATUS = { dalam_proses: "Dalam proses", siap: "Siap", diambil: "Telah diambil", batal: "Batal" };
const STATUS_CLS = { dalam_proses: "proses", siap: "siap", diambil: "diambil", batal: "batal" };

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = v => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return isFinite(n) ? n : 0; };
const rm = v => Number(v || 0).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dmy = d => { if (!d) return "-"; const [y, m, dd] = String(d).slice(0, 10).split("-"); return y ? `${dd}/${m}/${y}` : "-"; };
const addMonths = (d, n) => { const x = new Date((d || today()) + "T00:00:00"); x.setMonth(x.getMonth() + n); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const waNo = p => { let d = String(p || "").replace(/\D/g, ""); if (!d) return ""; if (d.startsWith("0")) d = "6" + d; else if (!d.startsWith("6")) d = "60" + d; return d; };

const totals = j => {
  const parts = (j.items || []).reduce((a, i) => a + num(i.qty) * num(i.price), 0);
  const labour = (j.labour || []).reduce((a, i) => a + num(i.amount), 0);
  const disc = Math.min(num(j.discount), parts + labour);
  const total = parts + labour - disc;
  const paid = (j.payments || []).reduce((a, p) => a + num(p.amount), 0);
  return { parts, labour, disc, total, paid, bal: Math.max(0, +(total - paid).toFixed(2)), over: Math.max(0, +(paid - total).toFixed(2)) };
};

let S = null;

export function mountServis(host, ctx) {
  const root = host.shadowRoot || host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${CSS}</style><div class="shell" id="app"></div><div class="ov" id="ed"></div><div class="ov" id="dv"></div><div class="toast" id="toast"></div>`;
  S = { root, client: ctx.client, profile: ctx.profile || {}, rows: [], custs: [], loaded: false, err: "", filter: "semua", q: "", J: null, busy: false };
  S.isOwner = S.profile.role === "owner";
  const app = root.getElementById("app");
  app.addEventListener("click", onList);
  app.addEventListener("input", e => { if (e.target.id === "q") { S.q = e.target.value; renderList(); } });
  const ed = root.getElementById("ed");
  ed.addEventListener("click", onEdClick);
  ed.addEventListener("input", onEdInput);
  ed.addEventListener("change", onEdInput);
  render();
  load();
}

const $ = id => S.root.getElementById(id);
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove("show"), 2600); }

async function load() {
  try {
    const [a, b] = await Promise.all([
      S.client.from("service_jobs").select("*").order("job_date", { ascending: false }).order("created_at", { ascending: false }).limit(3000),
      S.client.from("customers").select("id,full_name,phone").order("full_name").limit(5000),
    ]);
    if (a.error) throw a.error;
    S.rows = a.data || []; S.custs = b.data || []; S.err = ""; S.loaded = true;
  } catch (e) { S.err = e?.message || String(e); }
  render();
}

function stat(r) { const t = totals(r); return t; }
function render() {
  const app = $("app");
  if (S.err) { app.innerHTML = `<div class="empty">Tidak dapat memuatkan servis: ${esc(S.err)}<br><br><button class="btn" data-a="reload">Cuba lagi</button></div>`; return; }
  const ym = today().slice(0, 7);
  const act = S.rows.filter(r => r.status !== "batal");
  const month = act.filter(r => String(r.job_date).startsWith(ym));
  const monthTotal = month.reduce((a, r) => a + stat(r).total, 0);
  const owed = act.reduce((a, r) => a + stat(r).bal, 0);
  const soon = act.filter(r => r.next_date && r.next_date >= today() && r.next_date <= addMonths(today(), 1)).length;
  app.innerHTML = `
    <div class="head"><div><div class="kick">Bengkel</div><h2>Servis Kenderaan</h2><div class="mute">Invois, resit bayaran dan peringatan servis seterusnya</div></div>
      <button class="btn pri" data-a="new">+ Servis baharu</button></div>
    <div class="kpis">
      <div class="kpi"><small>Servis bulan ini</small><b>${month.length}</b></div>
      <div class="kpi ok"><small>Nilai bulan ini</small><b>RM ${rm(monthTotal)}</b></div>
      <div class="kpi warn"><small>Belum dibayar</small><b>RM ${rm(owed)}</b></div>
      <div class="kpi"><small>Servis akan datang (30 hari)</small><b>${soon}</b></div>
    </div>
    <div class="bar"><input id="q" type="search" placeholder="Cari plat, nama, no. telefon atau no. servis" value="${esc(S.q)}"></div>
    <div class="chips">${[["semua", "Semua"], ["dalam_proses", "Dalam proses"], ["siap", "Siap"], ["hutang", "Belum bayar"], ["next", "Servis akan datang"]].map(([k, t]) => `<button class="chip${S.filter === k ? " on" : ""}" data-a="f" data-f="${k}">${t}</button>`).join("")}</div>
    <div id="list"></div>`;
  renderList();
}

function renderList() {
  const el = $("list"); if (!el) return;
  if (!S.loaded) { el.innerHTML = '<div class="empty">Memuatkan…</div>'; return; }
  const q = S.q.trim().toLowerCase().replace(/\s+/g, " ");
  let rows = S.rows.filter(r => {
    if (S.filter === "dalam_proses" || S.filter === "siap") { if (r.status !== S.filter) return false; }
    if (S.filter === "hutang" && !(r.status !== "batal" && stat(r).bal > 0)) return false;
    if (S.filter === "next" && !(r.status !== "batal" && r.next_date && r.next_date >= today())) return false;
    if (!q) return true;
    return [r.plate, r.cust_name, r.cust_phone, r.job_no, r.model, r.make].join(" ").toLowerCase().includes(q) || String(r.plate).toLowerCase().includes(q.replace(/\s/g, ""));
  });
  if (S.filter === "next") rows = rows.slice().sort((a, b) => String(a.next_date).localeCompare(String(b.next_date)));
  if (!rows.length) { el.innerHTML = '<div class="empty">Tiada rekod servis.</div>'; return; }
  el.innerHTML = rows.slice(0, 200).map(r => {
    const t = stat(r);
    const pay = r.status === "batal" ? "" : t.total <= 0 ? "" : t.bal > 0 ? `<span class="bd hutang">Baki RM ${rm(t.bal)}</span>` : `<span class="bd lunas">Lunas</span>`;
    const nx = r.next_date ? `<span class="bd next">Servis seterusnya ${dmy(r.next_date)}${r.odo_next ? " · " + r.odo_next.toLocaleString("en-MY") + " km" : ""}</span>` : "";
    return `<div class="row" data-a="open" data-id="${r.id}">
      <div><div class="pl">${esc(r.plate || "-")} <span class="nm">${esc([r.make, r.model].filter(Boolean).join(" "))}</span></div><div class="nm">${esc(r.cust_name || "-")} · ${esc(r.job_no || "")} · ${dmy(r.job_date)}</div></div>
      <div class="am">RM ${rm(t.total)}</div>
      <div class="sub"><span class="bd ${STATUS_CLS[r.status] || ""}">${STATUS[r.status] || r.status}</span>${pay}${nx}</div></div>`;
  }).join("");
}

function onList(e) {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const a = b.dataset.a;
  if (a === "reload") { S.err = ""; load(); }
  else if (a === "f") { S.filter = b.dataset.f; render(); }
  else if (a === "new") openEditor(null);
  else if (a === "open") openEditor(S.rows.find(r => r.id === b.dataset.id));
}

/* ---------- Editor ---------- */
function blank() {
  return { id: null, job_no: "", job_date: today(), customer_id: null, cust_name: "", cust_phone: "", plate: "", make: "", model: "", chassis: "", engine_no: "", cc: "",
    odo_in: "", odo_next: "", next_date: "", next_notes: "", mechanic: "", diagnosis: "", items: [{ part: "", desc: "", qty: "1", price: "" }], labour: [], discount: "",
    payments: [], notes: "", status: "dalam_proses" };
}
function fromRow(r) {
  const b = blank(), safe = {};
  for (const k of Object.keys(r || {})) safe[k] = r[k] == null && typeof b[k] === "string" ? "" : r[k];
  return { ...b, ...safe, odo_in: r.odo_in ?? "", odo_next: r.odo_next ?? "", next_date: r.next_date || "", discount: r.discount ? String(r.discount) : "",
    items: (r.items || []).map(i => ({ part: i.part || "", desc: i.desc || "", qty: String(i.qty ?? 1), price: String(i.price ?? "") })),
    labour: (r.labour || []).map(i => ({ desc: i.desc || "", amount: String(i.amount ?? "") })),
    payments: (r.payments || []).map(p => ({ date: p.date || today(), amount: String(p.amount ?? ""), method: p.method || "Tunai", ref: p.ref || "" })) };
}
function openEditor(r) {
  S.J = r ? fromRow(r) : blank();
  S.J.items.length || S.J.items.push({ part: "", desc: "", qty: "1", price: "" });
  renderEditor(); $("ed").classList.add("show"); $("ed").scrollTop = 0;
}
function closeEditor() { $("ed").classList.remove("show"); S.J = null; }

function renderEditor() {
  const J = S.J, ed = $("ed"), keep = ed.scrollTop;
  const t = totals(J);
  ed.innerHTML = `<div class="sheet">
    <div class="head"><div><div class="kick">${J.id ? esc(J.job_no) : "Servis baharu"}</div><h2>${J.id ? "Kemas kini servis" : "Borang servis kenderaan"}</h2></div><button class="btn sm" data-a="close">Tutup</button></div>

    <div class="sec"><h3>Pelanggan</h3>
      <label class="f">Pilih pelanggan sedia ada<input list="cl" id="custpick" placeholder="Taip nama atau no. telefon" autocomplete="off"></label>
      <datalist id="cl">${S.custs.map(c => `<option value="${esc(c.full_name)}${c.phone ? " · " + esc(c.phone) : ""}"></option>`).join("")}</datalist>
      <div class="g2" style="margin-top:10px"><label class="f">Nama pelanggan *<input data-k="cust_name" value="${esc(J.cust_name)}"></label>
        <label class="f">No. telefon<input data-k="cust_phone" type="tel" inputmode="tel" value="${esc(J.cust_phone)}"></label></div></div>

    <div class="sec"><h3>Kenderaan</h3>
      <div class="g2"><label class="f">No. kenderaan (plat) *<input data-k="plate" id="plate" value="${esc(J.plate)}" style="text-transform:uppercase;font-weight:800" autocapitalize="characters"></label>
        <label class="f">Tarikh servis<input data-k="job_date" type="date" value="${esc(J.job_date)}"></label></div>
      <div id="hist" class="mute" style="margin:6px 0 0"></div>
      <div class="g3" style="margin-top:10px"><label class="f">Jenama<input data-k="make" value="${esc(J.make)}" placeholder="Perodua"></label>
        <label class="f">Model<input data-k="model" value="${esc(J.model)}" placeholder="Myvi SE"></label>
        <label class="f">CC<input data-k="cc" value="${esc(J.cc)}" placeholder="1.5"></label>
        <label class="f">No. chassis<input data-k="chassis" value="${esc(J.chassis)}"></label>
        <label class="f">No. enjin<input data-k="engine_no" value="${esc(J.engine_no)}"></label>
        <label class="f">Odometer masuk (km)<input data-k="odo_in" type="number" inputmode="numeric" min="0" value="${esc(J.odo_in)}"></label></div></div>

    <div class="sec"><h3>Item barang</h3>
      <div class="lnh"><span>No. part</span><span>Keterangan</span><span>Kuantiti</span><span>Harga seunit</span><span></span></div>
      ${J.items.map((i, n) => `<div class="ln"><input data-l="items" data-n="${n}" data-f="part" value="${esc(i.part)}"><input data-l="items" data-n="${n}" data-f="desc" value="${esc(i.desc)}" placeholder="cth: Water pump"><input data-l="items" data-n="${n}" data-f="qty" type="number" inputmode="decimal" min="0" step="any" value="${esc(i.qty)}"><input data-l="items" data-n="${n}" data-f="price" type="number" inputmode="decimal" min="0" step="any" value="${esc(i.price)}"><button class="x" data-a="del" data-l="items" data-n="${n}" aria-label="Buang">×</button></div>`).join("")}
      <button class="btn sm" data-a="add" data-l="items">+ Tambah item</button></div>

    <div class="sec"><h3>Caj upah</h3>
      ${J.labour.map((i, n) => `<div class="ln lab"><input data-l="labour" data-n="${n}" data-f="desc" value="${esc(i.desc)}" placeholder="cth: Upah servis"><input data-l="labour" data-n="${n}" data-f="amount" type="number" inputmode="decimal" min="0" step="any" value="${esc(i.amount)}"><button class="x" data-a="del" data-l="labour" data-n="${n}" aria-label="Buang">×</button></div>`).join("")}
      <button class="btn sm" data-a="add" data-l="labour">+ Tambah caj upah</button>
      <label class="f" style="margin-top:12px">Diskaun (RM)<input data-k="discount" type="number" inputmode="decimal" min="0" step="any" value="${esc(J.discount)}"></label>
      <div class="tot" id="tot">${totHtml(t)}</div></div>

    <div class="sec"><h3>Bayaran diterima</h3>
      ${J.payments.map((p, n) => `<div class="ln pay"><input data-l="payments" data-n="${n}" data-f="date" type="date" value="${esc(p.date)}"><input data-l="payments" data-n="${n}" data-f="amount" type="number" inputmode="decimal" min="0" step="any" value="${esc(p.amount)}" placeholder="RM"><select data-l="payments" data-n="${n}" data-f="method">${METHODS.map(m => `<option${m === p.method ? " selected" : ""}>${m}</option>`).join("")}</select><button class="x" data-a="del" data-l="payments" data-n="${n}" aria-label="Buang">×</button></div>`).join("")}
      <div class="quick"><button class="btn sm" data-a="addpay">+ Tambah bayaran</button><button class="btn sm" data-a="paybal">Bayar baki penuh</button></div></div>

    <div class="sec"><h3>Catatan kerja &amp; servis seterusnya</h3>
      <label class="f">Catatan diagnos mekanik &amp; kerja dibuat<textarea data-k="diagnosis" placeholder="- Tukar radiator&#10;- Tukar water pump">${esc(J.diagnosis)}</textarea></label>
      <div class="g2" style="margin-top:10px"><label class="f">Servis seterusnya (km)<input data-k="odo_next" type="number" inputmode="numeric" min="0" value="${esc(J.odo_next)}"></label>
        <label class="f">Jangkaan tarikh servis seterusnya<input data-k="next_date" type="date" value="${esc(J.next_date)}"></label></div>
      <div class="quick"><button class="btn sm" data-a="nx" data-m="3">+3 bulan</button><button class="btn sm" data-a="nx" data-m="6">+6 bulan</button><button class="btn sm" data-a="nxkm" data-km="5000">+5,000 km</button><button class="btn sm" data-a="nxkm" data-km="10000">+10,000 km</button></div>
      <label class="f" style="margin-top:10px">Catatan servis seterusnya<textarea data-k="next_notes" placeholder="- Engine oil&#10;- Oil filter">${esc(J.next_notes)}</textarea></label>
      <div class="g2" style="margin-top:10px"><label class="f">Diservis oleh<input data-k="mechanic" value="${esc(J.mechanic)}" placeholder="Nama mekanik"></label>
        <label class="f">Status<select data-k="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${J.status === k ? " selected" : ""}>${v}</option>`).join("")}</select></label></div></div>

    <div class="foot"><div class="in">
      <button class="btn pri" data-a="save">Simpan</button>
      <button class="btn" data-a="doc" data-k="invois">Invois</button>
      <button class="btn" data-a="doc" data-k="resit">Resit</button>
      ${S.isOwner && J.id ? '<button class="btn bad" data-a="delete">Padam</button>' : ""}
    </div></div></div>`;
  ed.scrollTop = keep;
  histHint();
}
function totHtml(t) {
  return `<div><span>Jumlah barang</span><b>RM ${rm(t.parts)}</b></div><div><span>Jumlah caj upah</span><b>RM ${rm(t.labour)}</b></div>
    ${t.disc ? `<div><span>Diskaun</span><b>- RM ${rm(t.disc)}</b></div>` : ""}<div class="big"><span>Jumlah keseluruhan</span><b>RM ${rm(t.total)}</b></div>
    <div><span>Telah dibayar</span><b>RM ${rm(t.paid)}</b></div><div class="baki${t.bal <= 0 && t.total > 0 ? " ok" : ""}"><span>${t.over ? "Lebihan bayaran" : "Baki"}</span><b>RM ${rm(t.over || t.bal)}</b></div>`;
}
function histHint() {
  const el = $("hist"); if (!el || !S.J) return;
  const pl = String(S.J.plate || "").toUpperCase().replace(/\s+/g, "");
  if (pl.length < 3) { el.textContent = ""; return; }
  const prev = S.rows.filter(r => r.plate === pl && r.id !== S.J.id);
  if (!prev.length) { el.textContent = ""; return; }
  const last = prev[0];
  el.innerHTML = `Pernah diservis ${prev.length}×. Terakhir ${dmy(last.job_date)}${last.odo_in ? " pada " + last.odo_in.toLocaleString("en-MY") + " km" : ""}. <button class="btn sm" data-a="fillprev" style="margin-left:6px">Guna maklumat lama</button>`;
}
function updTot() { const el = $("tot"); if (el) el.innerHTML = totHtml(totals(S.J)); }

function onEdInput(e) {
  const t = e.target, J = S.J; if (!J) return;
  if (t.id === "custpick") {
    const v = t.value.trim(), nm = v.split(" · ")[0];
    const c = S.custs.find(x => `${x.full_name}${x.phone ? " · " + x.phone : ""}` === v) || S.custs.find(x => x.full_name === nm);
    if (c && e.type === "change") { J.customer_id = c.id; J.cust_name = c.full_name || ""; J.cust_phone = c.phone || ""; renderEditor(); }
    return;
  }
  if (t.dataset.k) {
    let v = t.value;
    if (t.dataset.k === "plate") { v = v.toUpperCase().replace(/\s+/g, ""); t.value = v; }
    J[t.dataset.k] = v;
    if (t.dataset.k === "plate") histHint();
    if (t.dataset.k === "discount") updTot();
  } else if (t.dataset.l) {
    const row = J[t.dataset.l][+t.dataset.n]; if (row) row[t.dataset.f] = t.value;
    updTot();
  }
}

function clean(J) {
  for (const k of ["cust_name","cust_phone","plate","make","model","chassis","engine_no","cc","next_notes","mechanic","diagnosis","discount","odo_in","odo_next","next_date","job_date"]) J[k] = J[k] == null ? "" : String(J[k]);
  return {
    job_date: J.job_date || today(), customer_id: J.customer_id || null, cust_name: J.cust_name.trim(), cust_phone: J.cust_phone.trim() || null,
    plate: String(J.plate).toUpperCase().replace(/\s+/g, ""), make: J.make.trim() || null, model: J.model.trim() || null, chassis: J.chassis.trim() || null,
    engine_no: J.engine_no.trim() || null, cc: J.cc.trim() || null, odo_in: J.odo_in === "" ? null : Math.max(0, Math.round(num(J.odo_in))),
    odo_next: J.odo_next === "" ? null : Math.max(0, Math.round(num(J.odo_next))), next_date: J.next_date || null, next_notes: J.next_notes.trim() || null,
    mechanic: J.mechanic.trim() || null, diagnosis: J.diagnosis.trim() || null,
    items: J.items.filter(i => i.desc.trim()).map(i => ({ part: i.part.trim(), desc: i.desc.trim(), qty: num(i.qty) || 1, price: num(i.price) })),
    labour: J.labour.filter(i => i.desc.trim() || num(i.amount)).map(i => ({ desc: i.desc.trim() || "Caj upah", amount: num(i.amount) })),
    discount: Math.max(0, num(J.discount)),
    payments: J.payments.filter(p => num(p.amount) > 0).map(p => ({ date: p.date || today(), amount: num(p.amount), method: p.method || "Tunai", ref: (p.ref || "").trim() })),
    notes: J.notes || null, status: J.status,
  };
}

async function save(silent) {
  const J = S.J;
  if (!J.cust_name.trim()) { toast("Isi nama pelanggan"); return null; }
  if (!String(J.plate).trim()) { toast("Isi no. kenderaan"); return null; }
  const body = clean(J);
  if (!body.items.length && !body.labour.length) { toast("Tambah sekurang-kurangnya satu item atau caj upah"); return null; }
  if (S.busy) return null; S.busy = true;
  try {
    const q = J.id ? S.client.from("service_jobs").update(body).eq("id", J.id).select().single() : S.client.from("service_jobs").insert(body).select().single();
    const { data, error } = await q;
    if (error) throw error;
    const i = S.rows.findIndex(r => r.id === data.id);
    if (i >= 0) S.rows[i] = data; else S.rows.unshift(data);
    S.J = fromRow(data);
    if (!silent) toast("Disimpan: " + data.job_no);
    return data;
  } catch (e) { toast("Gagal simpan: " + (e?.message || e)); return null; } finally { S.busy = false; }
}

function onEdClick(e) { onEdClick2(e).catch(err => { S.busy = false; toast("Ralat: " + (err?.message || err)); }); }
async function onEdClick2(e) {
  const b = e.target.closest("[data-a]"); if (!b || !S.J) return;
  const a = b.dataset.a, J = S.J;
  if (a === "close") { closeEditor(); render(); }
  else if (a === "add") { J[b.dataset.l].push(b.dataset.l === "items" ? { part: "", desc: "", qty: "1", price: "" } : { desc: "", amount: "" }); renderEditor(); }
  else if (a === "del") { J[b.dataset.l].splice(+b.dataset.n, 1); if (b.dataset.l === "items" && !J.items.length) J.items.push({ part: "", desc: "", qty: "1", price: "" }); renderEditor(); }
  else if (a === "addpay") { J.payments.push({ date: today(), amount: "", method: "Tunai", ref: "" }); renderEditor(); }
  else if (a === "paybal") { const t = totals(J); if (t.bal <= 0) { toast("Tiada baki"); return; } J.payments.push({ date: today(), amount: String(t.bal), method: "Tunai", ref: "" }); renderEditor(); }
  else if (a === "nx") { J.next_date = addMonths(J.job_date, +b.dataset.m); renderEditor(); }
  else if (a === "nxkm") { J.odo_next = String(Math.round(num(J.odo_in)) + +b.dataset.km); if (!num(J.odo_in)) toast("Isi odometer masuk dahulu"); renderEditor(); }
  else if (a === "fillprev") {
    const pl = String(J.plate).toUpperCase().replace(/\s+/g, ""), p = S.rows.find(r => r.plate === pl && r.id !== J.id);
    if (p) { for (const k of ["customer_id", "cust_name", "cust_phone", "make", "model", "chassis", "engine_no", "cc"]) if (p[k]) J[k] = p[k]; renderEditor(); }
  }
  else if (a === "save") { b.disabled = true; const d = await save(); b.disabled = false; if (d) { closeEditor(); render(); } }
  else if (a === "doc") {
    const d = await save(true); if (!d) return;
    if (b.dataset.k === "resit" && !(d.payments || []).length) { toast("Belum ada bayaran untuk dijana resit"); renderEditor(); return; }
    renderEditor(); openDoc(d, b.dataset.k);
  }
  else if (a === "delete") {
    if (!J.id || !confirm("Padam rekod servis " + J.job_no + "? Tindakan ini tidak boleh dibatalkan.")) return;
    const { error } = await S.client.from("service_jobs").delete().eq("id", J.id);
    if (error) { toast("Gagal padam: " + error.message); return; }
    S.rows = S.rows.filter(r => r.id !== J.id); closeEditor(); render(); toast("Dipadam");
  }
}

/* ---------- Dokumen (invois / resit) ---------- */
export function docHtml(r, kind) {
  const t = totals(r), isR = kind === "resit";
  const origin = location.origin;
  const items = (r.items || []).map((i, n) => `<tr><td class="c">${n + 1}.</td><td>${esc(i.part)}</td><td>${esc(i.desc)}</td><td class="c">${num(i.qty).toFixed(2)} PC</td><td class="r">${rm(i.price)}</td><td class="r">${rm(num(i.qty) * num(i.price))}</td></tr>`).join("");
  const lab = (r.labour || []).map((i, n) => `<tr><td class="c">${n + 1}.</td><td></td><td>${esc(i.desc)}</td><td></td><td></td><td class="r">${rm(i.amount)}</td></tr>`).join("");
  const pays = (r.payments || []).map((p, n) => `<tr><td class="c">${n + 1}.</td><td>${dmy(p.date)}</td><td>${esc(p.method)}${p.ref ? " · " + esc(p.ref) : ""}</td><td class="r">RM ${rm(p.amount)}</td></tr>`).join("");
  const lines = s => String(s || "").split(/\n/).map(x => x.trim()).filter(Boolean).map(x => `<div>${esc(x.startsWith("-") ? x : "- " + x)}</div>`).join("");
  const veh = `<tr><th>No. Kenderaan</th><th>Jenama</th><th>Model</th><th>No. Chassis</th><th>No. Enjin</th><th>CC</th></tr><tr><td class="c b">${esc(r.plate)}</td><td class="c">${esc(r.make || "-")}</td><td class="c">${esc(r.model || "-")}</td><td class="c">${esc(r.chassis || "-")}</td><td class="c">${esc(r.engine_no || "-")}</td><td class="c">${esc(r.cc || "-")}</td></tr>`;
  const status = t.total > 0 && t.bal <= 0 ? '<span class="stamp ok">LUNAS</span>' : t.paid > 0 ? '<span class="stamp part">BAYARAN SEBAHAGIAN</span>' : (isR ? "" : '<span class="stamp due">BELUM DIBAYAR</span>');
  return `<!doctype html><html lang="ms"><head><meta charset="utf-8"><title>${isR ? "Resit" : "Invois"} ${esc(r.job_no)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#111;font:13px/1.45 Arial,Helvetica,sans-serif;min-width:794px}
.page{max-width:794px;margin:0 auto;padding:26px 28px 30px}
.top{display:flex;gap:16px;align-items:center;border-bottom:3px solid #f5c400;padding-bottom:14px}
.top img{width:84px;height:84px;object-fit:contain;background:#000;border-radius:8px}.top .co{flex:1;font-size:12px;color:#333}.top .co b{display:block;font-size:20px;color:#000;letter-spacing:.02em}
.ttl{text-align:center;margin:20px 0 14px;font-size:22px;font-weight:900;letter-spacing:.08em}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 28px;margin-bottom:14px}.meta div{display:flex;gap:8px}.meta b{min-width:128px}.meta span{flex:1}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #444;padding:5px 7px;vertical-align:top}th{background:#f1f1f1;font-size:12px}
.c{text-align:center}.r{text-align:right;white-space:nowrap}.b{font-weight:800}.sec td{background:#fafafa;font-weight:800;text-decoration:underline;border-top:2px solid #444}
.items{margin-top:12px}.tot{margin-left:auto;margin-top:10px;width:300px}.tot td{border:0;padding:3px 7px}.tot .g td{font-weight:900;font-size:15px;border-top:2px solid #111;padding-top:6px}
h4{margin:18px 0 5px;font-size:14px}.box{border:1px solid #bbb;border-radius:6px;padding:9px 12px;white-space:pre-wrap}
.stamp{display:inline-block;border:3px solid;border-radius:8px;padding:4px 12px;font-weight:900;letter-spacing:.08em;transform:rotate(-6deg);font-size:16px}
.stamp.ok{color:#1a8a46;border-color:#1a8a46}.stamp.part{color:#c27a00;border-color:#c27a00}.stamp.due{color:#c0392b;border-color:#c0392b}
.pay{display:flex;gap:18px;align-items:flex-start;margin-top:16px;border:1px dashed #999;border-radius:8px;padding:12px}.pay img{width:118px;height:118px;object-fit:contain}
.terms{font-size:11.5px;color:#333;margin-top:16px}.terms p{margin:0 0 5px}
.sign{display:flex;justify-content:space-between;gap:30px;margin-top:34px;font-size:12px}.sign div{flex:1;text-align:center}.sign i{display:block;border-top:1px solid #111;margin-top:46px;padding-top:4px;font-style:normal}
.foot{text-align:center;color:#666;font-size:10.5px;margin-top:22px}
@media print{@page{size:A4;margin:8mm}.page{padding:0;break-inside:avoid}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div class="page">
<div class="top"><img src="${origin}${COMPANY.logo}" alt=""><div class="co"><b>${COMPANY.name}</b>No. Pendaftaran: ${COMPANY.reg}<br>${COMPANY.addr}<br>Tel / WhatsApp: ${COMPANY.tel}</div></div>
<div class="ttl">${isR ? "RESIT BAYARAN" : "INVOIS SERVIS"} ${status}</div>
<div class="meta">
<div><b>No. ${isR ? "Resit" : "Invois"}</b>: <span><b>${esc(r.job_no)}</b></span></div><div><b>Tarikh</b>: <span>${dmy(isR && (r.payments || []).length ? r.payments[r.payments.length - 1].date : r.job_date)}</span></div>
<div><b>Nama Pelanggan</b>: <span>${esc(r.cust_name)}</span></div><div><b>No. Telefon</b>: <span>${esc(r.cust_phone || "-")}</span></div>
<div><b>No. Kenderaan</b>: <span><b>${esc(r.plate)}</b></span></div><div><b>Servis Terakhir</b>: <span><b>${r.odo_in ? Number(r.odo_in).toLocaleString("en-MY") + " KM" : "-"}</b></span></div>
<div><b>Servis Akan Datang</b>: <span><b>${r.odo_next ? Number(r.odo_next).toLocaleString("en-MY") + " KM" : "-"}</b></span></div><div><b>Jangkaan Tarikh</b>: <span><b>${r.next_date ? dmy(r.next_date) : "-"}</b></span></div>
<div><b>Diservis oleh</b>: <span>${esc(r.mechanic || "")}</span></div><div><b>Tarikh Servis</b>: <span>${dmy(r.job_date)}</span></div></div>
<table>${veh}</table>
<table class="items"><tr><th style="width:36px">No.</th><th style="width:80px">No. Part</th><th>Keterangan</th><th style="width:78px">Kuantiti</th><th style="width:84px">Harga Seunit (RM)</th><th style="width:92px">Jumlah Harga (RM)</th></tr>
${items ? `<tr class="sec"><td></td><td colspan="5">ITEM BARANG</td></tr>${items}` : ""}${lab ? `<tr class="sec"><td></td><td colspan="5">CAJ UPAH</td></tr>${lab}` : ""}</table>
<table class="tot"><tr><td>Jumlah Harga Barang (RM)</td><td class="r">${rm(t.parts)}</td></tr><tr><td>Jumlah Caj Upah (RM)</td><td class="r">${rm(t.labour)}</td></tr><tr><td>Jumlah Diskaun (RM)</td><td class="r">${rm(t.disc)}</td></tr>
<tr class="g"><td>Jumlah Keseluruhan (RM)</td><td class="r">${rm(t.total)}</td></tr><tr><td>Jumlah Telah Dibayar (RM)</td><td class="r">${rm(t.paid)}</td></tr><tr><td><b>${t.over ? "Lebihan Bayaran" : "Jumlah Baki"} (RM)</b></td><td class="r"><b>${rm(t.over || t.bal)}</b></td></tr></table>
${r.diagnosis ? `<h4>Catatan Diagnos Mekanik &amp; Kerja Dibuat (Servis Semasa)</h4><div class="box">${lines(r.diagnosis)}</div>` : ""}
${r.next_notes ? `<h4>Keterangan Servis Seterusnya / Catatan</h4><div class="box">${lines(r.next_notes)}</div>` : ""}
${pays ? `<h4>Transaksi / Sejarah Pembayaran</h4><table><tr><th style="width:36px">No.</th><th style="width:100px">Tarikh</th><th>Kaedah</th><th style="width:110px">Jumlah</th></tr>${pays}</table>` : ""}
${!isR && t.bal > 0 ? `<div class="pay"><img src="${origin}${COMPANY.qr}" alt="DuitNow QR" onerror="this.style.display='none'"><div><b>Cara pembayaran</b><br>Imbas DuitNow QR atau bayar tunai di kaunter.<br>Sila nyatakan no. kenderaan <b>${esc(r.plate)}</b> sebagai rujukan.<br><br><b>Baki perlu dibayar: RM ${rm(t.bal)}</b></div></div>` : ""}
<div class="terms"><h4>Terma &amp; Syarat</h4>
<p>1. Tiada jaminan dan waranti diberikan untuk barangan yang dibawa oleh pelanggan sendiri.</p>
<p>2. Apabila kenderaan telah siap dibaiki sepenuhnya, pelanggan perlu mengambil kenderaan secepat mungkin dalam tempoh seminggu. Jika tiada sebarang tindakan dibuat, pihak kami tidak akan bertanggungjawab ke atas segala kerosakan dan kehilangan terhadap kenderaan tersebut.</p>
<p>3. Kenderaan yang telah siap diselenggara / dibaiki hanya dibenarkan diambil / dibawa balik oleh pelanggan setelah pembayaran telah selesai dibuat.</p>
<p>4. Penjelasan bayaran segera adalah amat dihargai oleh kami.</p></div>
<div class="sign"><div><i>Tandatangan pelanggan</i></div><div><i>Disahkan oleh ${COMPANY.name}</i></div></div>
<div class="foot">Nota: Dokumen ini dijana oleh sistem Abe Din Auto${isR ? " dan sah tanpa tandatangan" : ""}.</div>
</div><script>(function(){var z=Math.min(1,(window.innerWidth||794)/794);if(z<1)document.body.style.zoom=z;var p=document.querySelector('.page');addEventListener('beforeprint',function(){document.body.style.zoom=1;p.style.zoom=1;var h=p.scrollHeight;if(h>1040)p.style.zoom=1040/h});addEventListener('afterprint',function(){p.style.zoom='';if(z<1)document.body.style.zoom=z})})();</script></body></html>`;
}

export function docLink(r, kind) { return r.share_token ? `${location.origin}/servis-dokumen.html?t=${r.share_token}&k=${kind}` : ""; }
function waText(r, kind) {
  const t = totals(r), link = docLink(r, kind);
  const head = kind === "resit" ? `*RESIT BAYARAN ${r.job_no}*` : `*INVOIS SERVIS ${r.job_no}*`;
  return [`Assalamualaikum ${r.cust_name},`, "", head, `Kenderaan : ${r.plate}${r.model ? " (" + [r.make, r.model].filter(Boolean).join(" ") + ")" : ""}`,
    `Tarikh servis : ${dmy(r.job_date)}`, `Jumlah : RM ${rm(t.total)}`, `Telah dibayar : RM ${rm(t.paid)}`, t.bal > 0 ? `*Baki : RM ${rm(t.bal)}*` : "*Status : LUNAS*",
    r.next_date ? `\nServis seterusnya dijangka ${dmy(r.next_date)}${r.odo_next ? " / " + Number(r.odo_next).toLocaleString("en-MY") + " km" : ""}.` : "",
    link ? `\n📄 ${kind === "resit" ? "Resit" : "Invois"} (lihat & muat turun PDF):\n${link}` : "",
    "", `Terima kasih kerana memilih ${COMPANY.name}.`].filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n");
}

function openDoc(r, kind) {
  const dv = $("dv"), no = waNo(r.cust_phone), label = kind === "resit" ? "Resit" : "Invois";
  const waUrl = () => `https://wa.me/${no}?text=${encodeURIComponent(waText(r, kind))}`;
  dv.innerHTML = `<div class="docbar">
    <button class="btn sm wa" data-d="share">📎 Kongsi PDF ke WhatsApp</button>
    <button class="btn sm pri" data-d="dl">⬇ Muat turun PDF</button>
    <button class="btn sm" data-d="open"${no ? "" : " disabled"}>💬 WhatsApp (mesej sahaja)</button>
    ${kind === "invois" ? '<button class="btn sm" data-d="resit">Lihat resit</button>' : '<button class="btn sm" data-d="invois">Lihat invois</button>'}
    <button class="btn sm" data-d="close">Tutup</button>
    <div class="mute" id="docmsg" style="flex-basis:100%"></div></div><iframe class="doc" id="docf" title="${kind}"></iframe>`;
  dv.classList.add("show"); dv.scrollTop = 0;
  $("docf").srcdoc = docHtml(r, kind);
  let pdf = null;
  const msg = t => { const m = $("docmsg"); if (m) m.textContent = t; };
  const getPdf = async () => {
    if (pdf) return pdf;
    msg("Menjana PDF…");
    const { buildServicePdf } = await import("./servis-pdf.js?v=2");
    pdf = await buildServicePdf(r, kind, { ...COMPANY, logo: location.origin + COMPANY.logo, qr: location.origin + COMPANY.qr });
    msg(""); return pdf;
  };
  const download = p => { const u = URL.createObjectURL(p.file); const a = document.createElement("a"); a.href = u; a.download = p.fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
  getPdf().catch(() => {}); // sedia awal supaya butang kongsi terus dalam gerak isyarat pengguna
  dv.onclick = async e => {
    const b = e.target.closest("[data-d]"); if (!b || b.disabled) return;
    const d = b.dataset.d;
    if (d === "close") { dv.classList.remove("show"); return; }
    if (d === "open") { if (no) window.open(waUrl(), "_blank"); return; }
    if (d === "resit" || d === "invois") {
      if (d === "resit" && !(r.payments || []).length) { toast("Belum ada bayaran untuk dijana resit"); return; }
      openDoc(r, d); return;
    }
    let p;
    try { p = await getPdf(); } catch (err) { msg("Gagal jana PDF: " + (err?.message || err)); return; }
    if (d === "dl") { download(p); msg(label + " PDF dimuat turun: " + p.fname); return; }
    if (d === "share") {
      const files = [p.file];
      if (!(navigator.canShare && navigator.canShare({ files })) || typeof navigator.share !== "function") {
        download(p); msg("Peranti ini tidak menyokong kongsi fail terus. PDF telah dimuat turun; lampirkan dalam WhatsApp."); return;
      }
      try { await navigator.clipboard?.writeText(waText(r, kind)); } catch (_) {}
      try {
        await navigator.share({ files, text: waText(r, kind), title: label + " " + r.job_no });
        msg("Menu kongsi dibuka. Pilih WhatsApp dan pelanggan. Jika mesej tiada, tampal (mesej telah disalin).");
      } catch (err) {
        if (err?.name === "AbortError") return;
        try { await navigator.share({ files, title: label + " " + r.job_no }); msg("PDF dikongsi. Mesej telah disalin — tampal dalam WhatsApp."); }
        catch (e2) { if (e2?.name !== "AbortError") { download(p); msg("Tidak dapat kongsi. PDF telah dimuat turun; lampirkan dalam WhatsApp."); } }
      }
    }
  };
}
