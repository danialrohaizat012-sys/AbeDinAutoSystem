// Abe Din Auto – modul Kalkulator (Loan, Insurans, Cukai Jalan).
// Dimuat oleh app.html melalui import("./js/kalkulator.js"). Tiada jadual Supabase: semua kiraan dibuat dalam pelayar.
// Kereta dalam inventori (bukan Sold) boleh dipilih untuk isi harga loan dan cc secara automatik.
// UI dalam Shadow DOM dengan palet gelap; js/shadow-theme.js tukar automatik untuk tema Terang.
//
// Sumber kadar (semak semula bila JPJ / BNM ubah):
//  - Loan sewa beli kereta: faedah rata (flat) = pinjaman × kadar × tahun.
//  - Insurans: jadual Tarif Motor lama (kereta persendirian). Sejak liberalisasi 2017 premium sebenar ikut syarikat
//    insurans, jadi ini anggaran. Cukai perkhidmatan 8% (sejak 1 Mac 2024) atas premium selepas NCD + duti setem RM10.
//  - Cukai jalan: jadual JPJ ikut cc (Semenanjung: saloon individu / saloon syarikat / bukan saloon;
//    Sabah & Sarawak: saloon / bukan saloon) dan jadual EV ikut kW berkuat kuasa 1 Jan 2026.

const LS_KEY = "ada-kalkulator-v2";
const WA_NO = "011-56366925";

// Katalog awam (latar putih): palet cerah. Dipasang melalui adoptedStyleSheets supaya shadow-theme.js tidak menukarnya.
const PUBLIC_CSS = `
:host{--bg:#fff;--card:#fff;--fg:#14130f;--mute:#6b6658;--line:#e7e2d6;--soft:#f7f5f0;--y:#f5c400;--y-soft:#fff4c7;--y-ink:#7a5b00;
  --seg-on:#14130f;--seg-on-ink:#fff;color-scheme:light}
.shell{max-width:none}
.res{background:#fff8dc;border-color:#f0d777}
.lines,.ln.tot{border-top-color:#e9d48a}
.big{color:#14130f}
.ln.neg b{color:#16803c}
tr.on td{color:#8a6400}
.toast{background:#14130f;border-color:#14130f}
.reset{background:#fff}
`;

const CSS = `
:host{display:block;--bg:#0a0a09;--card:#151412;--fg:#f4efe2;--mute:#a69f8c;--line:#2e2a20;--soft:#1e1c17;
  --y:#f5c400;--y-soft:#2e2608;--y-ink:#ffd84d;--ok:#3fae6b;
  --f:Inter,-apple-system,"Segoe UI",system-ui,sans-serif;color-scheme:dark}
*{box-sizing:border-box}
.shell{color:var(--fg);font:15px/1.45 var(--f);max-width:none;width:100%;margin:0}
button,input,select{font:inherit;color:inherit}
h2{margin:0;font-size:22px;font-weight:800}
.kick{font-size:11px;letter-spacing:.14em;color:var(--y);font-weight:700;text-transform:uppercase}
.mute{color:var(--mute);font-size:13px}
.head{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-bottom:14px}
.reset{width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--soft);font-size:20px;cursor:pointer;flex:none}
.tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;background:var(--soft);border:1px solid var(--line);border-radius:14px;margin-bottom:14px}
.tabs button{border:0;background:transparent;border-radius:10px;padding:10px 6px;font-weight:800;font-size:14px;cursor:pointer;color:var(--mute)}
.tabs button.on{background:var(--y);color:#0b0b0b}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:6px 16px 16px;margin-bottom:14px}
.pick{display:flex;gap:8px;align-items:center;margin-bottom:14px}
.pick select{flex:1;min-width:0}
.fld{display:block;padding:12px 0;border-bottom:1px solid var(--line)}
.fld:last-of-type{border-bottom:0}
.lbl{display:block;color:var(--y);font-weight:800;font-size:13.5px;margin-bottom:6px;letter-spacing:.02em}
.row{display:flex;align-items:center;gap:10px}
.inp{flex:1;min-width:0;background:transparent;border:0;font-size:24px;font-weight:800;padding:2px 0;outline:none}
.inp::placeholder{color:var(--mute);opacity:.6}
.unit{color:var(--mute);font-weight:700;font-size:16px;flex:none}
select.sel,.pick select{width:100%;background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:11px 12px;font-size:15px;font-weight:700;outline:none}
.seg{display:inline-grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;padding:3px;background:var(--soft);border:1px solid var(--line);border-radius:11px;flex:none}
.seg.full{display:grid;width:100%}
.seg button{border:0;background:transparent;border-radius:8px;padding:8px 14px;font-weight:800;font-size:13.5px;cursor:pointer;color:var(--mute)}
.seg button.on{background:var(--seg-on,var(--fg));color:var(--seg-on-ink,#0b0b0b)}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.chips button{border:1px solid var(--line);background:var(--soft);border-radius:999px;padding:6px 12px;font-weight:800;font-size:13px;cursor:pointer}
.chips button.on{background:var(--y-soft);border-color:var(--y);color:var(--y-ink)}
.res{background:linear-gradient(150deg,#211c08,#14120d);border:1px solid #5a4a0d;border-radius:18px;padding:16px;margin-bottom:14px}
.big{font-size:34px;font-weight:900;color:var(--y-ink);line-height:1.1;margin:4px 0 2px}
.big small{font-size:15px;color:var(--mute);font-weight:700}
.lines{margin-top:12px;border-top:1px dashed #4a3e12;padding-top:8px}
.ln{display:flex;justify-content:space-between;gap:10px;padding:5px 0;font-size:14.5px}
.ln span{color:var(--mute)}
.ln b{font-weight:800;text-align:right}
.ln.tot{border-top:1px solid #4a3e12;margin-top:4px;padding-top:9px;font-size:16px}
.ln.tot span{color:var(--fg);font-weight:800}
.ln.neg b{color:#7fd6a0}
table{width:100%;border-collapse:collapse;margin-top:6px;font-size:14px}
th,td{text-align:right;padding:8px 6px;border-bottom:1px solid var(--line)}
th:first-child,td:first-child{text-align:left}
th{color:var(--mute);font-weight:700;font-size:12.5px}
tr.on td{color:var(--y-ink);font-weight:800}
.acts{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.btn{border:1px solid var(--line);background:var(--soft);border-radius:14px;padding:12px 14px;font-weight:800;font-size:14.5px;cursor:pointer}
.btn.pri{background:var(--y);border-color:var(--y);color:#0b0b0b}
.btn.wa{background:#25d366;border-color:#25d366;color:#fff;width:100%;display:flex;align-items:center;justify-content:center;gap:8px;font-size:16px;min-height:52px}
.carline{display:flex;align-items:center;gap:8px;background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:14px;font-weight:700;font-size:14px}
.note{color:var(--mute);font-size:12.5px;line-height:1.5;margin:4px 2px 0}
.note.warn{color:#d4101c;font-size:13.5px;font-weight:600;line-height:1.55;margin:10px 2px 6px;padding:10px 12px;border:1.5px solid #d4101c;border-radius:12px;background:rgba(212,16,28,.06);animation:warnBlink 1.1s ease-in-out infinite}
.note.warn b{font-weight:800}
@keyframes warnBlink{0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(212,16,28,.35)}50%{opacity:.35;box-shadow:0 0 0 5px rgba(212,16,28,0)}}
@media (prefers-reduced-motion:reduce){.note.warn{animation:none}}
.toast{font-family:var(--f);position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#000;color:#fff;border:1px solid var(--y);padding:10px 16px;border-radius:12px;font-weight:700;font-size:14px;display:none;z-index:50}
.toast.show{display:block}
@media(min-width:760px){.grid2{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:16px;align-items:start}.grid2 .card,.grid2 .res{margin-bottom:0}}
`;

// ---------- Kadar ----------
const INS_BANDS = [ // [had cc, komprehensif RM1,000 pertama (Semenanjung, Timur), pihak ketiga (Semenanjung, Timur)]
  [1400, 273.80, 196.20, 120.60, 67.20],
  [1650, 305.50, 220.00, 135.00, 75.60],
  [2200, 339.10, 243.90, 151.20, 85.20],
  [3050, 372.60, 266.50, 167.40, 93.60],
  [4100, 404.30, 290.40, 181.80, 101.40],
  [4250, 436.00, 314.20, 196.20, 110.40],
  [4400, 469.60, 338.10, 212.40, 118.20],
  [Infinity, 501.30, 361.90, 226.80, 126.60],
];
const INS_PER_1000 = { sm: 26.00, tm: 20.30 };
const NCD = [[0, "Tiada – 0%"], [25, "1 tahun – 25%"], [30, "2 tahun – 30%"], [38.33, "3 tahun – 38.33%"], [45, "4 tahun – 45%"], [55, "5 tahun+ – 55%"]];
const SST = 0.08, STAMP = 10;

// [had atas cc, asas RM, kadar progresif per cc, cc mula progresif]
const RT = {
  sm_saloon:  [[1000, 20], [1200, 55], [1400, 70], [1600, 90], [1800, 200, .40, 1600], [2000, 280, .50, 1800], [2500, 380, 1.00, 2000], [3000, 880, 2.50, 2500], [Infinity, 2130, 4.50, 3000]],
  sm_company: [[1000, 20], [1200, 110], [1400, 140], [1600, 180], [1800, 400, .80, 1600], [2000, 560, 1.00, 1800], [2500, 760, 3.00, 2000], [3000, 2260, 7.50, 2500], [Infinity, 6010, 13.50, 3000]],
  sm_nonsaloon: [[1000, 20], [1200, 85], [1400, 100], [1600, 120], [1800, 300, .30, 1600], [2000, 360, .40, 1800], [2500, 440, .80, 2000], [3000, 840, 1.60, 2500], [Infinity, 1640, 1.60, 3000]],
  tm_saloon:  [[1000, 20], [1200, 44], [1400, 56], [1600, 72], [1800, 160, .32, 1600], [2000, 224, .25, 1800], [2500, 274, .50, 2000], [3000, 524, 1.00, 2500], [Infinity, 1024, 1.35, 3000]],
  tm_nonsaloon: [[1000, 20], [1200, 42.50], [1400, 50], [1600, 60], [1800, 165, .17, 1600], [2000, 199, .22, 1800], [2500, 243, .44, 2000], [3000, 463, .88, 2500], [Infinity, 903, 1.20, 3000]],
};
// EV 2026: [had atas kW, asas RM, tambahan per blok 10kW, kW mula blok]
const EV = [[100, 20, 10, 50], [210, 80, 20, 110], [310, 305, 30, 220], [410, 615, 50, 320], [510, 1140, 100, 420], [610, 2165, 150, 520], [710, 3690, 200, 620], [810, 5715, 250, 720], [910, 8240, 300, 820], [1010, 11265, 350, 920]];
const CAR_TYPES = [["saloon", "Saloon / Individu"], ["company", "Saloon / Syarikat"], ["nonsaloon", "Bukan Saloon (MPV, SUV, Pikap)"]];

// ---------- Kiraan ----------
export function calcLoan({ price, down, downMode, years, rate }) {
  price = Math.max(0, +price || 0); years = Math.max(0, +years || 0); rate = Math.max(0, +rate || 0);
  const dp = Math.min(price, Math.max(0, downMode === "pct" ? price * (+down || 0) / 100 : +down || 0));
  const loan = price - dp, interest = loan * rate / 100 * years, total = loan + interest, months = Math.round(years * 12);
  return { price, dp, loan, interest, total, months, monthly: months ? total / months : 0 };
}
export function calcInsurance({ value, cover, region, cc, ncd }) {
  const b = INS_BANDS.find(x => (+cc || 0) <= x[0]) || INS_BANDS[0], east = region === "tm";
  let basic;
  if (cover === "tp") basic = east ? b[4] : b[3];
  else {
    const v = Math.max(0, +value || 0), extra = Math.max(0, Math.ceil((v - 1000) / 1000));
    basic = (east ? b[2] : b[1]) + extra * INS_PER_1000[east ? "tm" : "sm"];
  }
  const disc = basic * (+ncd || 0) / 100, net = basic - disc, sst = net * SST;
  return { basic, disc, net, sst, stamp: STAMP, total: net + sst + STAMP };
}
export function calcRoadTax({ fuel, cc, kw, region, type }) {
  if (fuel === "ev") {
    const k = Math.max(0, +kw || 0);
    if (k > 1010) return 20000;
    const g = EV.find(x => k <= x[0]);
    return g[1] + Math.max(0, Math.ceil((k - g[3]) / 10)) * g[2];
  }
  const c = Math.max(0, +cc || 0);
  const key = region === "tm" ? (type === "nonsaloon" ? "tm_nonsaloon" : "tm_saloon") : type === "company" ? "sm_company" : type === "nonsaloon" ? "sm_nonsaloon" : "sm_saloon";
  const r = RT[key].find(x => c <= x[0]);
  return r[1] + (r[2] ? (c - r[3]) * r[2] : 0);
}

// ---------- UI ----------
let DEF = {
  tab: "loan", carId: "",
  loan: { price: "", down: "", downMode: "rm", years: 9, rate: 6, lender: "" },
  ins: { value: "", cover: "comp", region: "sm", cc: 1000, ncd: 0 },
  rt: { fuel: "petrol", cc: "", kw: "", region: "sm", type: "saloon" },
};
let S = null;
const rm = n => "RM " + Number(n || 0).toLocaleString("ms-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rm0 = n => "RM" + Number(n || 0).toLocaleString("ms-MY", { maximumFractionDigits: 0 });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = s => { const n = parseFloat(String(s ?? "").replace(/,/g, "")); return isFinite(n) ? n : 0; };
const fmtIn = v => v === "" || v == null ? "" : Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 });

function loadState() {
  try { const j = JSON.parse(localStorage.getItem(LS_KEY) || "null"); if (j) return { ...structuredClone(DEF), ...j, loan: { ...DEF.loan, ...j.loan }, ins: { ...DEF.ins, ...j.ins }, rt: { ...DEF.rt, ...j.rt } }; } catch (_) {}
  return structuredClone(DEF);
}
function saveState() { if (S?.public) return; try { const { tab, carId, loan, ins, rt } = S; localStorage.setItem(LS_KEY, JSON.stringify({ tab, carId, loan, ins, rt })); } catch (_) {} }

export function mountKalkulator(host, ctx = {}) {
  const root = host.shadowRoot || host.attachShadow({ mode: "open" });
  if (ctx.mode === "public") return mountPublic(root, ctx);
  root.innerHTML = `<style>${CSS}</style><div class="shell" id="app"></div><div class="toast" id="toast"></div>`;
  S = { root, ...loadState(), lenders: [], startSale: typeof ctx.startSale === "function" ? ctx.startSale : null,
    vehicles: (Array.isArray(ctx.vehicles) ? ctx.vehicles : []).filter(v => String(v.status || "").toLowerCase() !== "sold" && !v.withdrawn_at) };
  if (S.carId && !S.vehicles.some(v => String(v.id) === String(S.carId))) S.carId = "";
  const app = root.getElementById("app");
  app.addEventListener("click", onClick);
  app.addEventListener("input", onInput);
  app.addEventListener("change", onChange);
  render();
  // Senarai bank / syarikat kredit + kadar (V180). Gagal senyap: kalkulator tetap jalan tanpa senarai.
  if (typeof ctx.loadLenders === "function") Promise.resolve(ctx.loadLenders()).then(L => {
    S.lenders = Array.isArray(L) ? L : [];
    const cur = S.lenders.find(l => l.name === S.loan.lender);
    if (S.loan.lender && !cur) S.loan.lender = "";
    if (S.tab === "loan") render();
  }).catch(() => {});
}

// ---------- Mod katalog awam ----------
// ctx: { mode:"public", car:{title, price, cashPrice, cc, year, link}, defaults:{rate, deposit_pct, tenure_years}, waUrl(text), agentRef }
function mountPublic(root, ctx) {
  const css = CSS + PUBLIC_CSS;
  let styled = false;
  try { if (root.adoptedStyleSheets !== undefined && typeof CSSStyleSheet === "function") { const sh = new CSSStyleSheet(); sh.replaceSync(css); root.adoptedStyleSheets = [sh]; styled = true; } } catch (_) {}
  root.innerHTML = `${styled ? "" : `<style>/* ada-light */${css}</style>`}<div class="shell" id="app"></div><div class="toast" id="toast"></div>`;
  const car = ctx.car || null, d = ctx.defaults || {};
  const price = num(car?.price), cash = num(car?.cashPrice) || price, cc = num(car?.cc);
  DEF = {
    tab: "loan", carId: "",
    loan: { price: price || "", down: num(d.deposit_pct ?? 0), downMode: "pct", years: parseInt(car?.year, 10) ? tenureForYear(car.year) : (num(d.tenure_years) || 9), rate: d.rate == null ? 6 : num(d.rate), lender: "" },
    ins: { value: cash || "", cover: "comp", region: "sm", cc: cc ? (INS_BANDS[insBandIdx(cc)][0] === Infinity ? 99999 : INS_BANDS[insBandIdx(cc)][0]) : 1400, ncd: 0 },
    rt: { fuel: "petrol", cc: cc || "", kw: "", region: "sm", type: "saloon" },
  };
  S = { root, ...structuredClone(DEF), public: true, car, lenders: [], startSale: null, vehicles: [],
    waUrl: typeof ctx.waUrl === "function" ? ctx.waUrl : t => "https://wa.me/601156366925?text=" + encodeURIComponent(t), agentRef: ctx.agentRef || "" };
  const app = root.getElementById("app");
  app.addEventListener("click", onClick);
  app.addEventListener("input", onInput);
  app.addEventListener("change", onChange);
  render();
}

const $ = id => S.root.getElementById(id);
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove("show"), 2200); }
// Tempoh loan lalai ikut tahun kereta: 2016 ke atas = 9 tahun; setiap tahun lebih lama, tempoh turun 1 tahun (minimum 5).
export function tenureForYear(y) {
  y = parseInt(y, 10);
  if (!y) return 9;
  return Math.max(5, Math.min(9, 9 - (2016 - y)));
}
const carLabel = v => [v.make, v.model, v.model_year].filter(Boolean).join(" ") + (v.plate ? " · " + v.plate : "");
const selCar = () => S.vehicles.find(v => String(v.id) === String(S.carId));

function render() {
  const t = S.tab;
  $("app").innerHTML = `
  <div class="head"><div><div class="kick">${S.public ? "Kalkulator Kereta" : "Alat Jualan"}</div><h2>${t === "loan" ? "Kalkulator Loan" : t === "ins" ? "Kalkulator Insurans" : "Kalkulator Cukai Jalan"}</h2></div>
    <button class="reset" data-act="reset" title="Set semula" aria-label="Set semula">↺</button></div>
  <div class="tabs" role="tablist">${[["loan", "Loan"], ["ins", "Insurans"], ["rt", "Cukai Jalan"]].map(([k, l]) => `<button role="tab" aria-selected="${k === t}" class="${k === t ? "on" : ""}" data-tab="${k}">${l}</button>`).join("")}</div>
  ${S.public && S.car?.title ? `<div class="carline">🚗 ${esc(S.car.title)}</div>` : ""}
  ${S.vehicles.length ? `<div class="pick"><select id="car" aria-label="Pilih kereta dari stok"><option value="">🚗 Isi dari stok (pilihan)</option>${S.vehicles.map(v => `<option value="${esc(v.id)}" ${String(v.id) === String(S.carId) ? "selected" : ""}>${esc(carLabel(v))}</option>`).join("")}</select></div>` : ""}
  <div class="grid2">${t === "loan" ? loanForm() : t === "ins" ? insForm() : rtForm()}<div id="out"></div></div>`;
  renderOut();
}

function field(label, inner) { return `<label class="fld"><span class="lbl">${label}</span>${inner}</label>`; }
function seg(name, val, opts, full) { return `<div class="seg ${full ? "full" : ""}" role="group">${opts.map(([k, l]) => `<button type="button" data-seg="${name}" data-v="${k}" class="${String(val) === String(k) ? "on" : ""}">${l}</button>`).join("")}</div>`; }

function loanForm() {
  const L = S.loan;
  return `<div class="card">
  ${field(S.public && S.car?.price ? "Harga Kereta (Loan)" : "Harga Kereta", `<div class="row"><input class="inp" id="price" inputmode="decimal" placeholder="0" value="${fmtIn(L.price)}"><span class="unit">RM</span></div>`)}
  <div class="fld"><span class="lbl">Deposit</span><div class="row"><input class="inp" id="down" inputmode="decimal" placeholder="0" value="${fmtIn(L.down)}" aria-label="Deposit">${seg("downMode", L.downMode, [["rm", "RM"], ["pct", "%"]])}</div>
    <div class="chips">${(L.downMode === "pct" ? [0, 10, 20] : [0, 1000, 2000, 3000]).map(x => `<button type="button" data-down="${x}" class="${num(L.down) === x ? "on" : ""}">${L.downMode === "pct" ? x + "%" : x ? rm0(x) : "Tiada"}</button>`).join("")}</div></div>
  <div class="fld"><span class="lbl">Tempoh Loan</span><div class="row"><input class="inp" id="years" inputmode="numeric" value="${esc(L.years)}" aria-label="Tempoh loan (tahun)"><span class="unit">tahun</span></div>
    <div class="chips">${[5, 6, 7, 8, 9].map(y => `<button type="button" data-years="${y}" class="${num(L.years) === y ? "on" : ""}">${y} thn</button>`).join("")}</div></div>
  ${S.lenders.length ? field("Bank / Syarikat Kredit", `<select class="sel" id="lender"><option value="">— Pilih (isi kadar automatik) —</option>${lenderGroups(L.lender)}</select>`) : ""}
  ${field("Kadar Faedah (flat, setahun)", `<div class="row"><input class="inp" id="rate" inputmode="decimal" value="${esc(L.rate)}"><span class="unit">%</span></div>${lenderRateNote()}`)}
  </div>`;
}

function lenderGroups(cur) {
  const opt = l => `<option value="${esc(l.name)}" ${l.name === cur ? "selected" : ""}>${esc(l.name)}${l.rate != null && l.rate !== "" ? " · " + Number(l.rate) + "%" : ""}</option>`;
  const grp = (t, list) => list.length ? `<optgroup label="${t}">${list.map(opt).join("")}</optgroup>` : "";
  return grp("Bank", S.lenders.filter(l => l.kind === "bank")) + grp("Syarikat kredit", S.lenders.filter(l => l.kind !== "bank"));
}
function lenderRateNote() {
  const l = S.lenders.find(x => x.name === S.loan.lender);
  if (!l) return "";
  return l.rate != null && l.rate !== "" ? `<span class="note" style="display:block">Kadar ${esc(l.name)}: ${Number(l.rate)}% (ditetapkan Owner)</span>`
    : `<span class="note" style="display:block">Kadar ${esc(l.name)} belum ditetapkan. Owner boleh set dalam Jualan → Urus senarai bank.</span>`;
}

function insForm() {
  const I = S.ins;
  return `<div class="card">
  ${I.cover === "comp" ? field("Nilai Pasaran (Jumlah Dilindungi)", `<div class="row"><input class="inp" id="value" inputmode="decimal" placeholder="0" value="${fmtIn(I.value)}"><span class="unit">RM</span></div>`) : ""}
  <div class="fld"><span class="lbl">Jenis Perlindungan</span>${seg("cover", I.cover, [["comp", "Komprehensif"], ["tp", "Pihak Ketiga"]], true)}</div>
  ${field("Lokasi", `<select class="sel" id="ins-region"><option value="sm" ${I.region === "sm" ? "selected" : ""}>Semenanjung Malaysia</option><option value="tm" ${I.region === "tm" ? "selected" : ""}>Sabah, Sarawak & Labuan</option></select>`)}
  ${field("Kapasiti Enjin", `<select class="sel" id="ins-cc">${INS_BANDS.map((b, i) => { const lo = i ? INS_BANDS[i - 1][0] + 1 : 0, val = b[0] === Infinity ? 99999 : b[0]; return `<option value="${val}" ${insBandIdx(I.cc) === i ? "selected" : ""}>${b[0] === Infinity ? "Melebihi 4,400 cc" : lo.toLocaleString("en-US") + " – " + b[0].toLocaleString("en-US") + " cc"}</option>`; }).join("")}</select>`)}
  ${field("Diskaun Tanpa Tuntutan (NCD)", `<select class="sel" id="ins-ncd">${NCD.map(([v, l]) => `<option value="${v}" ${+I.ncd === v ? "selected" : ""}>${l}</option>`).join("")}</select>`)}
  </div>`;
}
const insBandIdx = cc => INS_BANDS.findIndex(x => (+cc || 0) <= x[0]);

function rtForm() {
  const R = S.rt, ev = R.fuel === "ev";
  return `<div class="card">
  <div class="fld"><span class="lbl">Jenis Kenderaan</span>${seg("fuel", R.fuel, [["petrol", "Petrol / Diesel"], ["ev", "EV"]], true)}</div>
  ${ev ? field("Kuasa Motor (kW, rujuk geran)", `<div class="row"><input class="inp" id="kw" inputmode="decimal" placeholder="0" value="${esc(R.kw)}"><span class="unit">kW</span></div>`)
       : field("Kapasiti Enjin", `<div class="row"><input class="inp" id="cc" inputmode="numeric" placeholder="0" value="${esc(R.cc)}"><span class="unit">cc</span></div>`)}
  ${ev ? "" : `${field("Wilayah", `<select class="sel" id="rt-region"><option value="sm" ${R.region === "sm" ? "selected" : ""}>Semenanjung Malaysia</option><option value="tm" ${R.region === "tm" ? "selected" : ""}>Sabah & Sarawak</option></select>`)}
  ${field("Jenis Kereta / Pemilikan", `<select class="sel" id="rt-type">${CAR_TYPES.map(([k, l]) => `<option value="${k}" ${R.type === k ? "selected" : ""}>${l}</option>`).join("")}</select>`)}
  <p class="note">Saloon: Sedan / Hatchback / Coupe / Wagon / Convertible. ${R.region === "tm" ? "Di Sabah & Sarawak kadar individu dan syarikat sama." : "Bukan saloon: kadar individu dan syarikat sama."}</p>`}
  </div>`;
}

function renderOut() {
  const o = $("out"); if (!o) return;
  if (S.tab === "loan") {
    const r = calcLoan(S.loan);
    const rows = [5, 6, 7, 8, 9].map(y => [y, calcLoan({ ...S.loan, years: y }).monthly]);
    o.innerHTML = `<div class="res"><div class="kick">Ansuran Bulanan</div><div class="big">${rm(r.monthly)} <small>/ bulan</small></div>
      <div class="mute">${r.months} bulan · faedah ${esc(num(S.loan.rate))}% setahun (flat)</div>
      <div class="lines">
        <div class="ln"><span>Harga kereta</span><b>${rm(r.price)}</b></div>
        <div class="ln"><span>Deposit</span><b>${rm(r.dp)}</b></div>
        <div class="ln"><span>Jumlah pinjaman</span><b>${rm(r.loan)}</b></div>
        <div class="ln"><span>Jumlah faedah</span><b>${rm(r.interest)}</b></div>
        <div class="ln tot"><span>Jumlah bayaran balik</span><b>${rm(r.total)}</b></div>
      </div></div>
      <div class="card"><span class="lbl" style="margin-top:10px">Banding tempoh</span><table><thead><tr><th>Tempoh</th><th>Ansuran / bulan</th></tr></thead><tbody>${rows.map(([y, m]) => `<tr class="${num(S.loan.years) === y ? "on" : ""}"><td>${y} tahun</td><td>${rm(m)}</td></tr>`).join("")}</tbody></table></div>
      ${saleBtn()}${actions()}
      ${S.public ? `<p class="note warn" role="note"><b>⚠ PENTING:</b> Bagi pembelian secara <b>LOAN</b>, ansuran bulanan di atas <b>sudah termasuk</b> roadtax, insurans, Puspakom, tukar nama dan processing fees. Bagi pembelian secara <b>CASH</b>, harga adalah <b>harga kereta sahaja</b>.</p><p class="note">* Anggaran sahaja, ikut kaedah faedah rata (flat) sewa beli. Ansuran sebenar tertakluk kelulusan bank / syarikat kredit dan kadar faedah.</p>` : `<p class="note">* Anggaran sahaja, ikut kaedah faedah rata (flat) sewa beli. Ansuran sebenar tertakluk kelulusan bank / syarikat kredit, kadar faedah, insurans dan caj lain.</p>`}`;
  } else if (S.tab === "ins") {
    const r = calcInsurance(S.ins);
    o.innerHTML = `<div class="res"><div class="kick">Anggaran Premium Setahun</div><div class="big">${rm(r.total)}</div>
      <div class="mute">${S.ins.cover === "comp" ? "Komprehensif" : "Pihak Ketiga"} · ${S.ins.region === "tm" ? "Sabah, Sarawak & Labuan" : "Semenanjung"}</div>
      <div class="lines">
        <div class="ln"><span>Premium asas</span><b>${rm(r.basic)}</b></div>
        <div class="ln neg"><span>NCD (${esc(S.ins.ncd)}%)</span><b>− ${rm(r.disc)}</b></div>
        <div class="ln"><span>Premium selepas NCD</span><b>${rm(r.net)}</b></div>
        <div class="ln"><span>Cukai perkhidmatan 8%</span><b>${rm(r.sst)}</b></div>
        <div class="ln"><span>Duti setem</span><b>${rm(r.stamp)}</b></div>
        <div class="ln tot"><span>Jumlah perlu dibayar</span><b>${rm(r.total)}</b></div>
      </div></div>${actions()}
      <p class="note">* Anggaran ikut jadual Tarif Motor lama. Sejak liberalisasi 2017, premium komprehensif sebenar berbeza ikut syarikat insurans, profil pemandu dan model kereta. Tidak termasuk tambahan seperti cermin, banjir atau pemandu tambahan.</p>`;
  } else {
    const R = S.rt, ev = R.fuel === "ev", has = ev ? num(R.kw) > 0 : num(R.cc) > 0;
    const v = has ? calcRoadTax({ ...R, cc: num(R.cc), kw: num(R.kw) }) : 0;
    o.innerHTML = `<div class="res"><div class="kick">Cukai Jalan Setahun</div><div class="big">${rm(v)}</div>
      <div class="mute">${ev ? (has ? esc(num(R.kw)) + " kW · EV" : "Masukkan kuasa motor (kW)") : has ? esc(num(R.cc).toLocaleString("en-US")) + " cc · " + (R.region === "tm" ? "Sabah & Sarawak" : "Semenanjung") + " · " + CAR_TYPES.find(x => x[0] === R.type)[1] : "Masukkan kapasiti enjin (cc)"}</div></div>
      ${actions()}
      <p class="note">* Ikut jadual JPJ${ev ? " untuk EV berkuat kuasa 1 Januari 2026 (ikut kW, bukan kWh bateri). Bagi EV di Sabah & Sarawak, sahkan amaun di MyJPJ" : ""}. Amaun di MyJPJ / kaunter JPJ semasa pembaharuan adalah muktamad. Langkawi, Labuan, Pangkor dan Tioman ada kadar berbeza.</p>`;
  }
}

function saleCar() { const c = selCar(); return c && ["available", "preparation"].includes(String(c.status || "").toLowerCase()) ? c : null; }
function saleBtn() {
  if (!S.startSale) return "";
  const c = saleCar();
  if (!c) return `<p class="note" style="margin:0 2px 10px">Pilih kereta dari stok (Available) untuk teruskan ke borang jualan loan.</p>`;
  return `<button class="btn pri" data-act="sale" style="width:100%;margin-bottom:8px">Teruskan Jualan Loan · ${esc(c.plate || "")} →</button>`;
}
function actions() {
  if (S.public) return `<button class="btn wa" data-act="wa"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 1-8 8 9 9 0 0 1-4-.9L3 20l1.9-4.7A8 8 0 1 1 20 11Z"/><path d="m8 9 2 4 4 2 2-2"/></svg>WhatsApp Anggaran Ini</button>`;
  return `<div class="acts"><button class="btn pri" data-act="wa">Kongsi WhatsApp</button><button class="btn" data-act="copy">Salin</button></div>`; }

function publicText() {
  const c = S.car, ttl = c?.title ? " " + c.title : " kereta anda", tail = (c?.link ? "\n" + c.link : "") + (S.agentRef ? "\nRuj. ejen: " + S.agentRef : "");
  if (S.tab === "loan") {
    const r = calcLoan(S.loan);
    return `Hi Abe Din Auto, saya berminat dengan${ttl} dan nak mohon loan.\n\nAnggaran saya:\n• Harga: ${rm(r.price)}\n• Deposit: ${rm(r.dp)}\n• Tempoh: ${num(S.loan.years)} tahun\n• Ansuran: ~${rm(r.monthly)}/bulan\n\nBoleh semak kelayakan saya?${tail}`;
  }
  if (S.tab === "ins") {
    const r = calcInsurance(S.ins);
    return `Hi Abe Din Auto, saya berminat dengan${ttl}. Boleh bantu sebut harga insurans?\n\nAnggaran saya: ${S.ins.cover === "comp" ? "Komprehensif" : "Pihak Ketiga"}, NCD ${S.ins.ncd}% · ~${rm(r.total)} setahun${tail}`;
  }
  const R = S.rt, v = calcRoadTax({ ...R, cc: num(R.cc), kw: num(R.kw) });
  return `Hi Abe Din Auto, saya berminat dengan${ttl}. Anggaran cukai jalan saya ~${rm(v)} setahun. Boleh bantu urusan roadtax & tukar nama?${tail}`;
}

function shareText() {
  if (S.public) return publicText();
  const c = selCar(), kereta = c ? `Kereta: ${carLabel(c)}\n` : "";
  if (S.tab === "loan") {
    const r = calcLoan(S.loan);
    return `🚗 *Anggaran Loan – Abe Din Auto*\n${kereta}Harga: ${rm(r.price)}\nDeposit: ${rm(r.dp)}\nJumlah pinjaman: ${rm(r.loan)}\nTempoh: ${num(S.loan.years)} tahun · faedah ${num(S.loan.rate)}% (flat)\n${S.loan.lender ? "Bank / kredit: " + S.loan.lender + "\n" : ""}\n*Ansuran: ${rm(r.monthly)} / bulan*\n\n_Anggaran sahaja, tertakluk kelulusan bank._\n📞 ${WA_NO}`;
  }
  if (S.tab === "ins") {
    const r = calcInsurance(S.ins);
    return `🛡️ *Anggaran Insurans – Abe Din Auto*\n${kereta}${S.ins.cover === "comp" ? "Komprehensif · nilai " + rm(num(S.ins.value)) : "Pihak Ketiga"}\nNCD: ${S.ins.ncd}%\n\n*Anggaran: ${rm(r.total)} setahun*\n(termasuk cukai 8% & duti setem)\n\n_Anggaran sahaja; premium sebenar ikut syarikat insurans._\n📞 ${WA_NO}`;
  }
  const R = S.rt, ev = R.fuel === "ev", v = calcRoadTax({ ...R, cc: num(R.cc), kw: num(R.kw) });
  return `📄 *Anggaran Cukai Jalan – Abe Din Auto*\n${kereta}${ev ? num(R.kw) + " kW (EV)" : num(R.cc) + " cc · " + CAR_TYPES.find(x => x[0] === R.type)[1]}\n\n*Cukai jalan: ${rm(v)} setahun*\n\n_Amaun di MyJPJ adalah muktamad._\n📞 ${WA_NO}`;
}

function applyCar(id) {
  S.carId = id;
  const c = selCar();
  if (c) {
    const loanPrice = num(c.loan_price) || num(c.promo_price) || num(c.asking_price);
    const cash = num(c.promo_price) || num(c.asking_price) || loanPrice;
    const cc = num(c.details?.engine_cc);
    if (loanPrice) S.loan.price = loanPrice;
    if (parseInt(c.model_year, 10)) S.loan.years = tenureForYear(c.model_year);
    if (cash) S.ins.value = cash;
    if (cc) { S.ins.cc = INS_BANDS[insBandIdx(cc)][0] === Infinity ? 99999 : INS_BANDS[insBandIdx(cc)][0]; S.rt.cc = cc; S.rt.fuel = "petrol"; }
    toast((cc ? "Harga & cc diisi dari stok" : "Harga diisi dari stok") + (parseInt(c.model_year, 10) ? " · tempoh " + S.loan.years + " tahun" : ""));
  }
  saveState(); render();
}

function onClick(e) {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.tab) { S.tab = b.dataset.tab; saveState(); render(); return; }
  if (b.dataset.seg) {
    const k = b.dataset.seg, v = b.dataset.v;
    if (k === "downMode") { if (S.loan.downMode !== v) { S.loan.downMode = v; S.loan.down = ""; } }
    else if (k === "cover") S.ins.cover = v;
    else if (k === "fuel") S.rt.fuel = v;
    saveState(); render(); return;
  }
  if (b.dataset.down != null) { S.loan.down = +b.dataset.down; saveState(); render(); return; }
  if (b.dataset.years) { S.loan.years = +b.dataset.years; saveState(); render(); return; }
  const act = b.dataset.act;
  if (act === "sale") {
    const c = saleCar(); if (!c || !S.startSale) return;
    const r = calcLoan(S.loan);
    S.startSale(c.id, { price_type: "loan", lender: S.loan.lender || "", tenure_months: r.months, monthly: r.monthly, deposit: r.dp });
    if (r.price && Math.abs(r.price - (num(c.loan_price) || num(c.asking_price))) > 0.5) toast("Nota: harga jualan ikut inventori, bukan harga dalam kalkulator");
    return;
  }
  if (act === "reset") { const t = S.tab; Object.assign(S, structuredClone({ loan: DEF.loan, ins: DEF.ins, rt: DEF.rt, carId: DEF.carId }), { tab: t }); saveState(); render(); toast("Diset semula"); }
  else if (act === "wa") { window.open(S.public ? S.waUrl(shareText()) : "https://wa.me/?text=" + encodeURIComponent(shareText()), "_blank", "noopener"); }
  else if (act === "copy") { navigator.clipboard?.writeText(shareText()).then(() => toast("Disalin"), () => toast("Tidak dapat salin")); }
}

const MONEY_IDS = { price: ["loan", "price"], down: ["loan", "down"], value: ["ins", "value"] };
const PLAIN_IDS = { years: ["loan", "years"], rate: ["loan", "rate"], cc: ["rt", "cc"], kw: ["rt", "kw"] };
function onInput(e) {
  const t = e.target, id = t.id;
  if (MONEY_IDS[id]) {
    const [g, k] = MONEY_IDS[id], raw = t.value.replace(/[^0-9.]/g, "");
    S[g][k] = raw === "" ? "" : num(raw);
    // Format ribuan sambil kekalkan kursor di hujung
    if (!raw.endsWith(".") && !/\.\d*0$/.test(raw)) t.value = raw === "" ? "" : fmtIn(num(raw));
  } else if (PLAIN_IDS[id]) {
    const [g, k] = PLAIN_IDS[id]; S[g][k] = t.value.replace(/[^0-9.]/g, "");
  } else return;
  saveState(); renderOut();
  if (id === "down" || id === "years") syncChips(id);
}
function syncChips(id) {
  const attr = id === "down" ? "data-down" : "data-years", cur = id === "down" ? num(S.loan.down) : num(S.loan.years);
  S.root.querySelectorAll(`[${attr}]`).forEach(b => b.classList.toggle("on", +b.getAttribute(attr) === cur));
}
function onChange(e) {
  const id = e.target.id, v = e.target.value;
  if (id === "car") return applyCar(v);
  if (id === "lender") {
    S.loan.lender = v;
    const l = S.lenders.find(x => x.name === v);
    if (l && l.rate != null && l.rate !== "") S.loan.rate = Number(l.rate);
    saveState(); render(); return;
  }
  const map = { "ins-region": ["ins", "region"], "ins-cc": ["ins", "cc"], "ins-ncd": ["ins", "ncd"], "rt-region": ["rt", "region"], "rt-type": ["rt", "type"] };
  if (!map[id]) return;
  const [g, k] = map[id]; S[g][k] = ["cc", "ncd"].includes(k) ? +v : v;
  saveState();
  if (id === "rt-region") render(); else renderOut();
}
