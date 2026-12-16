// Abe Din Auto – penjejak lokasi staff (berjalan di latar sistem selepas log masuk).
// Hantar lokasi ke track_ping() setiap N minit selagi staff sudah punch masuk dan belum punch balik.
// Server yang menentukan sama ada staff sedang bekerja; telefon hanya ikut jawapan server.
// * Pelayar web: lokasi hanya boleh diambil semasa sistem dibuka dan skrin menyala.
// * App Android (android-app/, Capacitor): plugin BackgroundGeolocation terus menjejak walaupun skrin dikunci,
//   dengan notifikasi tetap "Jejak lokasi waktu kerja". Lokasi dihantar melalui CapacitorHttp supaya tidak
//   diperlahankan oleh WebView di latar belakang.
// Jadual & fungsi: V184_JEJAK_LOKASI.sql. Dimulakan oleh app.html selepas profil dimuat.

const SB_URL = "https://buzpdyvvoiqgbeventwm.supabase.co";
const SB_KEY = "sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0";

const T = { client:null, uid:null, timer:null, working:null, intervalMin:5, lastSent:0, lastCheck:0, busy:false, denied:false,
  badge:null, lastAt:null, watcher:null, starting:false, latest:null };

const cap = () => window.Capacitor;
const isNative = () => !!cap()?.isNativePlatform?.() && !!cap()?.Plugins?.BackgroundGeolocation;
const BG = () => cap()?.Plugins?.BackgroundGeolocation;

function badge() {
  if (T.badge?.isConnected) return T.badge;
  const b = document.createElement("button");
  b.type = "button"; b.id = "ada-jejak-badge";
  b.style.cssText = "position:fixed;right:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 78px);z-index:9998;border:0;border-radius:999px;" +
    "padding:6px 11px;font:600 11.5px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;display:none";
  b.onclick = () => {
    if (T.denied) {
      if (isNative() && confirm("Akses lokasi ditolak. Buka tetapan app untuk benarkan lokasi?")) BG().openSettings();
      else if (!isNative()) alert("Akses lokasi ditolak. Buka tetapan pelayar/telefon dan benarkan lokasi untuk sistem ini, kemudian buka semula sistem.");
      return;
    }
    alert("Lokasi anda direkod setiap " + T.intervalMin + " minit semasa waktu kerja (selepas punch masuk hingga punch balik)." +
      (isNative() ? " Penjejakan berjalan walaupun skrin dikunci dan berhenti sendiri selepas punch balik." : " Lokasi hanya direkod semasa sistem ini dibuka. Penjejakan berhenti sendiri selepas punch balik."));
  };
  document.body.appendChild(b);
  return (T.badge = b);
}
function showBadge() {
  const b = badge();
  if (!T.working) { b.style.display = "none"; return; }
  b.style.display = "block";
  if (T.denied) { b.style.background = "#dc2626"; b.style.color = "#fff"; b.textContent = "📍 Lokasi dimatikan – tekan"; return; }
  b.style.background = "#111"; b.style.color = "#f1c64c";
  const t = T.lastAt ? T.lastAt.toLocaleTimeString("ms-MY", { hour:"numeric", minute:"2-digit" }) : "…";
  b.textContent = "📍 Lokasi dijejak · " + t;
}

async function battery() {
  try { if (navigator.getBattery) { const b = await navigator.getBattery(); return Math.round(b.level * 100); } } catch (_) {}
  return null;
}
function webPosition() {
  return new Promise((res, rej) => navigator.geolocation.getCurrentPosition(
    p => res({ lat:p.coords.latitude, lng:p.coords.longitude, acc:p.coords.accuracy }), rej,
    { enableHighAccuracy:true, timeout:25000, maximumAge:60000 }));
}

// Hantar ke server. Dalam app Android guna CapacitorHttp (native) supaya tetap jalan di latar belakang.
async function sendPing(pos) {
  const ua = navigator.userAgent;
  const body = { p_lat:pos.lat, p_lng:pos.lng, p_accuracy:pos.acc, p_battery:await battery(),
    p_source:(isNative() ? (cap()?.getPlatform?.() === "ios" ? "ios-app" : "android-app") : (/android/i.test(ua) ? "android" : /iphone|ipad/i.test(ua) ? "ios" : "web") + "-web") };
  if (isNative() && cap()?.Plugins?.CapacitorHttp) {
    const { data:s } = await T.client.auth.getSession();
    const token = s?.session?.access_token; if (!token) return null;
    const r = await cap().Plugins.CapacitorHttp.post({ url:(T.client.supabaseUrl || SB_URL) + "/rest/v1/rpc/track_ping",
      headers:{ apikey:T.client.supabaseKey || SB_KEY, Authorization:"Bearer " + token, "Content-Type":"application/json" }, data:body });
    if (r.status >= 300) return null;
    return typeof r.data === "string" ? JSON.parse(r.data) : r.data;
  }
  const { data, error } = await T.client.rpc("track_ping", body);
  return error ? null : data;
}

function handleReply(data) {
  if (!data) return;
  T.working = !!data.tracking;
  if (data.interval_min) T.intervalMin = data.interval_min;
  if (T.working) { T.lastSent = Date.now(); if (!data.skipped) T.lastAt = new Date(); }
  else stopNative();
  showBadge();
}

/* ---------- jejak native (app Android) ---------- */
async function startNative() {
  if (!isNative() || T.watcher || T.starting) return;
  T.starting = true;
  try {
    try { await cap().Plugins.LocalNotifications?.requestPermissions?.(); } catch (_) {}
    T.watcher = await BG().addWatcher({
      backgroundTitle:"ADA Sistem – waktu kerja",
      backgroundMessage:"Lokasi anda direkod sehingga punch balik.",
      requestPermissions:true, stale:false, distanceFilter:0,
    }, (loc, err) => {
      if (err) { if (err.code === "NOT_AUTHORIZED") { T.denied = true; showBadge(); } return; }
      if (!loc) return;
      T.denied = false;
      T.latest = { lat:loc.latitude, lng:loc.longitude, acc:loc.accuracy, at:Date.now() };
      if (Date.now() - T.lastSent >= T.intervalMin * 60000 - 5000) nativeSend();
    });
  } catch (_) { T.watcher = null; }
  finally { T.starting = false; }
}
async function stopNative() {
  const id = T.watcher; T.watcher = null; T.latest = null;
  if (id && isNative()) { try { await BG().removeWatcher({ id }); } catch (_) {} }
}
async function nativeSend() {
  if (T.busy || !T.latest) return;
  T.busy = true;
  try { handleReply(await sendPing(T.latest)); } catch (_) {} finally { T.busy = false; }
}

/* ---------- kitaran utama ---------- */
async function tick(force) {
  if (T.busy || !T.client || !T.uid) return;
  const native = isNative();
  if (!native && (!navigator.geolocation || document.visibilityState !== "visible")) return;
  const now = Date.now();
  // jika server kata tidak bekerja, semak semula setiap 5 minit sahaja (atau bila punch)
  if (T.working === false && !force && now - T.lastCheck < 5 * 60000) return;
  if (T.working && !force && now - T.lastSent < T.intervalMin * 60000 - 5000) return;
  T.busy = true; T.lastCheck = now;
  try {
    if (T.working === null || T.working === false) {
      // semakan murah dahulu: adakah punch terakhir hari ini bukan 'out'?
      const k = new Date(now + 8 * 3600000).toISOString().slice(0, 10);
      const from = new Date(Date.parse(k + "T00:00:00Z") - 8 * 3600000).toISOString();
      const { data } = await T.client.from("attendance_punches").select("kind").eq("staff_id", T.uid)
        .gte("punched_at", from).order("punched_at", { ascending:false }).limit(1);
      const last = data?.[0]?.kind;
      if (!last || last === "out") { T.working = false; stopNative(); showBadge(); return; }
      T.working = true; showBadge();
    }
    if (native) {
      if (!T.watcher) { T.busy = false; await startNative(); T.busy = true; }
      // lokasi dihantar oleh callback plugin; di sini hanya sandaran jika staff tidak bergerak lama
      if (T.latest && now - T.latest.at < 3 * 60000) handleReply(await sendPing(T.latest));
      return;
    }
    let p;
    try { p = await webPosition(); T.denied = false; }
    catch (e) { if (e?.code === 1) T.denied = true; showBadge(); return; }
    handleReply(await sendPing(p));
  } catch (_) {
  } finally { T.busy = false; }
}

export function startTracker(client, profile) {
  if (!client || !profile?.id) return;
  if (T.uid === profile.id && T.timer) return;
  stopTracker();
  T.client = client; T.uid = profile.id; T.working = null; T.lastSent = 0; T.lastCheck = 0;
  T.timer = setInterval(() => tick(false), 30000);
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("ada-punch", onPunch);
  tick(true);
}
export function stopTracker() {
  clearInterval(T.timer); T.timer = null; T.uid = null; T.working = null;
  stopNative();
  document.removeEventListener("visibilitychange", onVis);
  window.removeEventListener("ada-punch", onPunch);
  if (T.badge) T.badge.style.display = "none";
}
function onVis() { if (document.visibilityState === "visible") tick(false); }
function onPunch(e) {
  const k = e?.detail?.kind;
  T.working = k === "out" ? false : null; T.lastSent = 0;
  if (k === "out") { stopNative(); showBadge(); return; }
  setTimeout(() => tick(true), 1500);
}
