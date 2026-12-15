// Abe Din Auto – tab "Jejak" dalam Kehadiran (Owner): peta live staff, laluan harian, amaran luar kawasan & tiada isyarat.
// Data: staff_location_pings (V184_JEJAK_LOKASI.sql) + attendance_punches.
const KL = 8 * 3600000;
const LCSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
const COLORS = ["#2563eb","#16a34a","#db2777","#ea580c","#7c3aed","#0891b2","#ca8a04","#dc2626","#4f46e5","#059669"];

const J = { host:null, ctx:null, date:"", staff:"", pings:[], punches:[], map:null, layer:null, timer:null, loading:false, err:"", setOpen:false };

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const dayKey = t => new Date(new Date(t).getTime() + KL).toISOString().slice(0, 10);
const nowKey = () => dayKey(Date.now());
const klIso = k => new Date(Date.parse(k + "T00:00:00Z") - KL).toISOString();
const nextDay = k => new Date(Date.parse(k + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
const hm = t => { const d = new Date(new Date(t).getTime() + KL); let h = d.getUTCHours(); const m = d.getUTCMinutes(), ap = h < 12 ? "AM" : "PM"; h = h % 12 || 12; return `${h}:${String(m).padStart(2, "0")} ${ap}`; };
const ago = t => { const m = Math.round((Date.now() - new Date(t)) / 60000); return m < 1 ? "baru tadi" : m < 60 ? `${m} min lalu` : `${Math.floor(m / 60)}j ${m % 60}m lalu`; };
const distM = (a, b, c, d) => { const R = 6371000, r = x => x * Math.PI / 180; const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const nameOf = id => (J.ctx.staff.find(s => s.id === id) || {}).full_name || "Staff";
const colorOf = id => COLORS[Math.max(0, J.ctx.staff.findIndex(s => s.id === id)) % COLORS.length];
const $ = s => J.host.querySelector(s);

function loadLeaflet() {
  if (window.L?.map) return Promise.resolve(window.L);
  if (window.__adaLeafletP) return window.__adaLeafletP;
  return (window.__adaLeafletP = new Promise((res, rej) => {
    const sc = document.createElement("script"); sc.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    sc.onload = () => res(window.L); sc.onerror = () => { window.__adaLeafletP = null; rej(new Error("Peta tidak dapat dimuatkan")); };
    document.head.append(sc);
  }));
}

async function load() {
  const c = J.ctx.client, a = klIso(J.date), b = klIso(nextDay(J.date));
  let pq = c.from("staff_location_pings").select("*").gte("recorded_at", a).lt("recorded_at", b).order("recorded_at").limit(20000);
  let uq = c.from("attendance_punches").select("staff_id,kind,punched_at").gte("punched_at", a).lt("punched_at", b).order("punched_at").limit(5000);
  if (J.staff) { pq = pq.eq("staff_id", J.staff); uq = uq.eq("staff_id", J.staff); }
  const [p, u] = await Promise.all([pq, uq]);
  if (p.error) throw /staff_location_pings|schema cache/.test(p.error.message) ? new Error("Pangkalan data jejak belum dipasang (V184).") : p.error;
  if (u.error) throw u.error;
  J.pings = p.data || []; J.punches = u.data || [];
}

// Status setiap staff yang punch pada tarikh ini
function rows() {
  const st = J.ctx.settings || {}, stale = (st.track_stale_min || 15) * 60000, today = J.date === nowKey();
  const by = {};
  for (const p of J.punches) (by[p.staff_id] ||= { id:p.staff_id, punches:[], pings:[] }).punches.push(p);
  for (const p of J.pings) (by[p.staff_id] ||= { id:p.staff_id, punches:[], pings:[] }).pings.push(p);
  return Object.values(by).map(r => {
    const last = r.punches[r.punches.length - 1], firstIn = r.punches.find(p => p.kind === "in");
    const working = !!last && last.kind !== "out";
    const lp = r.pings[r.pings.length - 1];
    let status = "ok";
    if (!today || !working) status = "done";
    else if (!lp ? (firstIn && Date.now() - new Date(firstIn.punched_at) > stale) : Date.now() - new Date(lp.recorded_at) > stale) status = "stale";
    else if (lp?.inside === false) status = "out";
    let km = 0, outMin = 0;
    for (let i = 1; i < r.pings.length; i++) {
      const x = r.pings[i - 1], y = r.pings[i], d = distM(x.lat, x.lng, y.lat, y.lng);
      if (d > Math.max(30, (x.accuracy_m || 0) + (y.accuracy_m || 0))) km += d / 1000;
      if (x.inside === false) outMin += (new Date(y.recorded_at) - new Date(x.recorded_at)) / 60000;
    }
    return { ...r, last, firstIn, working, lp, status, km, outMin: Math.round(outMin) };
  }).sort((a, b) => ({ stale:0, out:1, ok:2, done:3 }[a.status] - { stale:0, out:1, ok:2, done:3 }[b.status]) || nameOf(a.id).localeCompare(nameOf(b.id)));
}
const CHIP = { ok:["Dalam kawasan","ok"], out:["Luar kawasan","bad"], stale:["Tiada isyarat","warn"], done:["Sudah balik","blue"] };

function settingsBox() {
  const s = J.ctx.settings || {};
  return `<details class="card full" ${J.setOpen ? "open" : ""} data-jset><summary style="cursor:pointer;font-weight:700">⚙️ Tetapan jejak lokasi</summary>
    <form data-jform style="display:grid;gap:10px;margin-top:10px">
      <label class="r" style="justify-content:flex-start;gap:8px"><input type="checkbox" name="track_enabled" ${s.track_enabled !== false ? "checked" : ""}> Hidupkan jejak lokasi selepas punch masuk</label>
      <label class="r" style="justify-content:flex-start;gap:8px"><input type="checkbox" name="track_notify_out" ${s.track_notify_out !== false ? "checked" : ""}> Notifikasi bila staff keluar kawasan kerja</label>
      <label>Rekod lokasi setiap (minit)<input class="field" type="number" min="1" max="60" name="track_interval_min" value="${esc(s.track_interval_min || 5)}"></label>
      <label>Amaran "Tiada isyarat" selepas (minit)<input class="field" type="number" min="5" max="240" name="track_stale_min" value="${esc(s.track_stale_min || 15)}"></label>
      <button class="btn" type="submit">Simpan tetapan</button>
      <small class="mute">Lokasi hanya dihantar semasa staff membuka sistem dan skrin menyala. Penjejakan berhenti sendiri selepas punch balik. Beritahu staff dan dapatkan persetujuan mereka (PDPA).</small>
    </form></details>`;
}

function html() {
  const list = rows(), today = J.date === nowKey();
  const cnt = k => list.filter(r => r.status === k).length;
  const opts = J.ctx.staff.filter(s => s.enabled !== false).map(s => `<option value="${esc(s.id)}" ${J.staff === s.id ? "selected" : ""}>${esc(s.full_name || "Staff")}</option>`).join("");
  const sel = J.staff ? list.find(r => r.id === J.staff) : null;
  let body;
  if (J.staff) {
    const ps = sel?.pings || [];
    body = `<div class="card full"><h3>Laluan ${esc(nameOf(J.staff))}</h3>
      ${sel ? `<div class="r" style="justify-content:flex-start;gap:6px;flex-wrap:wrap;margin-bottom:8px">${sel.firstIn ? `<span class="chip">Masuk ${hm(sel.firstIn.punched_at)}</span>` : ""}${sel.last?.kind === "out" ? `<span class="chip">Balik ${hm(sel.last.punched_at)}</span>` : ""}<span class="chip">${sel.km.toFixed(1)} km</span>${sel.outMin ? `<span class="chip bad">Luar kawasan ${sel.outMin} min</span>` : ""}<span class="chip">${ps.length} rekod</span></div>` : ""}
      ${ps.length ? `<div class="pl">${[...ps].reverse().map(p => `<button class="p" data-pt="${p.id}" style="text-align:left"><span class="meta"><span class="r" style="justify-content:flex-start;gap:6px"><b>${hm(p.recorded_at)}</b>${p.inside === false ? `<span class="chip bad">Luar · ${esc(p.distance_m)} m</span>` : p.inside ? `<span class="chip ok">${esc(p.location_name || "Dalam kawasan")}</span>` : ""}${p.battery != null ? `<span class="mute">🔋${p.battery}%</span>` : ""}</span><span class="mute" style="font-size:12px">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} · ±${Math.round(p.accuracy_m || 0)} m</span></span></button>`).join("")}</div>`
        : `<p class="mute">Tiada rekod lokasi pada tarikh ini.</p>`}</div>`;
  } else {
    body = `<div class="card full"><h3>${today ? "Status staff sekarang" : "Ringkasan staff"}</h3>
      ${list.length ? `<div class="pl">${list.map(r => { const [lab, cls] = CHIP[r.status]; return `<button class="p" data-staff="${esc(r.id)}" style="text-align:left">
        <span style="width:12px;height:12px;border-radius:50%;background:${colorOf(r.id)};flex:none;margin-top:4px"></span>
        <span class="meta"><span class="r" style="justify-content:flex-start;gap:6px;flex-wrap:wrap"><b>${esc(nameOf(r.id))}</b><span class="chip ${cls}">${lab}${r.status === "out" && r.lp ? ` · ${esc(r.lp.distance_m)} m` : ""}</span></span>
        <span class="mute" style="font-size:12px">${r.lp ? `Lokasi terakhir ${hm(r.lp.recorded_at)}${today ? ` (${ago(r.lp.recorded_at)})` : ""}${r.lp.battery != null ? ` · 🔋${r.lp.battery}%` : ""}` : "Belum ada lokasi dihantar"} · ${r.km.toFixed(1)} km${r.outMin ? ` · luar ${r.outMin} min` : ""}</span></span><span class="mute">›</span></button>`; }).join("")}</div>`
        : `<p class="mute">Tiada staff punch pada tarikh ini.</p>`}</div>`;
  }
  return `<link rel="stylesheet" href="${LCSS}">
    <div class="r" style="gap:8px;flex-wrap:wrap;justify-content:flex-start;margin-bottom:10px">
      <input type="date" class="field" data-jdate value="${esc(J.date)}" max="${nowKey()}" style="max-width:180px">
      <select class="field" data-jstaff style="max-width:240px"><option value="">Semua staff (peta live)</option>${opts}</select>
      <button class="sm" data-jreload>↻</button>${J.loading ? `<span class="mute">Memuatkan…</span>` : ""}
    </div>
    ${J.err ? `<div class="notice err">${esc(J.err)}</div>` : ""}
    ${!J.staff && today ? `<div class="tiles" style="margin-bottom:10px">
      <div class="tile"><small>Sedang bekerja</small><b>${list.filter(r => r.working).length}</b></div>
      <div class="tile t-r"><small>Luar kawasan</small><b>${cnt("out")}</b></div>
      <div class="tile t-y"><small>Tiada isyarat</small><b>${cnt("stale")}</b></div>
      <div class="tile"><small>Dalam kawasan</small><b>${cnt("ok")}</b></div></div>` : ""}
    <div data-jmap style="height:min(55vh,460px);width:100%;border-radius:14px;overflow:hidden;background:#e6e6e6;margin-bottom:12px"></div>
    <div class="col">${body}${settingsBox()}</div>`;
}

function drawMap() {
  const el = $("[data-jmap]"); if (!el) return;
  loadLeaflet().then(L => {
    if (!el.isConnected) return;
    if (J.map) { J.map.remove(); J.map = null; }
    J.map = L.map(el, { zoomControl:true }).setView([6.1, 102.28], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom:19, attribution:"© OpenStreetMap" }).addTo(J.map);
    const pts = [];
    for (const l of (J.ctx.locs || []).filter(l => l.active)) {
      L.circle([l.lat, l.lng], { radius:l.radius_m, color:"#e5b93b", weight:2, fillOpacity:.12 }).addTo(J.map).bindTooltip(l.name);
      pts.push([l.lat, l.lng]);
    }
    const dot = (color, label) => L.divIcon({ className:"", iconSize:[28, 28], iconAnchor:[14, 14],
      html:`<div style="width:26px;height:26px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);color:#fff;font:700 11px system-ui;display:grid;place-items:center">${esc(label)}</div>` });
    const list = rows();
    if (J.staff) {
      const ps = list.find(r => r.id === J.staff)?.pings || [];
      if (ps.length) {
        const ll = ps.map(p => [p.lat, p.lng]);
        L.polyline(ll, { color:colorOf(J.staff), weight:4, opacity:.8 }).addTo(J.map);
        ps.forEach((p, i) => {
          const end = i === 0 || i === ps.length - 1;
          (end ? L.marker([p.lat, p.lng], { icon:dot(i === 0 ? "#16a34a" : "#dc2626", i === 0 ? "M" : "A") })
               : L.circleMarker([p.lat, p.lng], { radius:5, color:p.inside === false ? "#dc2626" : colorOf(J.staff), fillOpacity:.9 }))
            .addTo(J.map).bindPopup(`<b>${hm(p.recorded_at)}</b><br>${p.inside === false ? `Luar kawasan · ${p.distance_m} m` : esc(p.location_name || "")}${p.battery != null ? `<br>🔋${p.battery}%` : ""}`);
        });
        pts.push(...ll);
      }
    } else {
      for (const r of list) {
        if (!r.lp) continue;
        const ini = nameOf(r.id).split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
        const color = r.status === "out" ? "#dc2626" : r.status === "stale" ? "#9ca3af" : colorOf(r.id);
        L.marker([r.lp.lat, r.lp.lng], { icon:dot(color, ini) }).addTo(J.map)
          .bindPopup(`<b>${esc(nameOf(r.id))}</b><br>${CHIP[r.status][0]} · ${hm(r.lp.recorded_at)}<br><a href="#" data-route="${esc(r.id)}">Lihat laluan</a>`);
        pts.push([r.lp.lat, r.lp.lng]);
      }
    }
    if (pts.length > 1) J.map.fitBounds(pts, { padding:[30, 30], maxZoom:17 });
    else if (pts.length) J.map.setView(pts[0], 16);
    J.map.on("popupopen", e => { const a = e.popup.getElement()?.querySelector("[data-route]"); if (a) a.onclick = ev => { ev.preventDefault(); J.staff = a.dataset.route; refresh(); }; });
    setTimeout(() => J.map?.invalidateSize(), 200);
  }).catch(e => { el.innerHTML = `<p class="mute" style="padding:12px">${esc(e.message)}</p>`; });
}

function paint() { if (!J.host?.isConnected) return; { const d = $("[data-jset]"); if (d) J.setOpen = d.open; } J.host.innerHTML = html(); drawMap(); }
async function refresh(silent) {
  if (!silent) { J.loading = true; paint(); }
  try { await load(); J.err = ""; } catch (e) { J.err = e.message || String(e); }
  J.loading = false; paint();
}

function onClick(e) {
  const t = e.target.closest("[data-staff],[data-jreload],[data-pt]"); if (!t) return;
  if (t.dataset.staff) { J.staff = t.dataset.staff; refresh(); }
  else if (t.hasAttribute("data-jreload")) refresh();
  else if (t.dataset.pt && J.map) { const p = J.pings.find(x => String(x.id) === t.dataset.pt); if (p) { J.map.setView([p.lat, p.lng], 17); J.host.querySelector("[data-jmap]")?.scrollIntoView({ behavior:"smooth", block:"center" }); } }
}
function onChange(e) {
  if (e.target.matches("[data-jdate]")) { J.date = e.target.value || nowKey(); refresh(); }
  else if (e.target.matches("[data-jstaff]")) { J.staff = e.target.value; refresh(); }
}
async function onSubmit(e) {
  if (!e.target.matches("[data-jform]")) return;
  e.preventDefault();
  const f = e.target, btn = f.querySelector("button[type=submit]");
  const patch = { track_enabled:f.track_enabled.checked, track_notify_out:f.track_notify_out.checked,
    track_interval_min:Math.min(60, Math.max(1, +f.track_interval_min.value || 5)), track_stale_min:Math.min(240, Math.max(5, +f.track_stale_min.value || 15)) };
  btn.disabled = true; btn.textContent = "Menyimpan…";
  const { error } = await J.ctx.client.from("attendance_settings").update(patch).eq("id", 1);
  if (error) { btn.disabled = false; btn.textContent = "Simpan tetapan"; return alert(error.message); }
  Object.assign(J.ctx.settings, patch); J.setOpen = true; paint();
}

export function mountJejak(host, ctx) {
  J.host = host; J.ctx = ctx;
  if (!J.date) J.date = nowKey();
  if (!host.__jejakBound) { host.addEventListener("click", onClick); host.addEventListener("change", onChange); host.addEventListener("submit", onSubmit); host.__jejakBound = true; }
  clearInterval(J.timer);
  J.timer = setInterval(() => { if (!host.isConnected) return clearInterval(J.timer);
    if (J.date === nowKey() && document.visibilityState === "visible" && !J.host.querySelector("[data-jset][open]")) refresh(true); }, 60000);
  refresh();
}
