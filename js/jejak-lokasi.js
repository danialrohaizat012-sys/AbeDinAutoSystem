// Abe Din Auto – penjejak lokasi staff (berjalan di latar sistem selepas log masuk).
// Hantar lokasi ke track_ping() setiap N minit selagi staff sudah punch masuk dan belum punch balik.
// Server yang menentukan sama ada staff sedang bekerja; telefon hanya ikut jawapan server.
// Had pelayar: lokasi hanya boleh diambil semasa sistem dibuka dan skrin menyala.
// Jadual & fungsi: V184_JEJAK_LOKASI.sql. Dimulakan oleh app.html selepas profil dimuat.

const T = { client:null, uid:null, timer:null, working:null, intervalMin:5, lastSent:0, lastCheck:0, busy:false, denied:false, badge:null, lastAt:null };

function badge() {
  if (T.badge?.isConnected) return T.badge;
  const b = document.createElement("button");
  b.type = "button"; b.id = "ada-jejak-badge";
  b.style.cssText = "position:fixed;right:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 78px);z-index:9998;border:0;border-radius:999px;" +
    "padding:6px 11px;font:600 11.5px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;display:none";
  b.onclick = () => alert(T.denied
    ? "Akses lokasi ditolak. Buka tetapan pelayar/telefon dan benarkan lokasi untuk sistem ini, kemudian buka semula sistem."
    : "Lokasi anda direkod setiap " + T.intervalMin + " minit semasa waktu kerja (selepas punch masuk hingga punch balik), dan hanya semasa sistem ini dibuka. Penjejakan berhenti sendiri selepas punch balik.");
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
function position() {
  return new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy:true, timeout:25000, maximumAge:60000 }));
}

async function tick(force) {
  if (T.busy || !T.client || !T.uid || !navigator.geolocation) return;
  if (document.visibilityState !== "visible") return;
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
      if (!last || last === "out") { T.working = false; showBadge(); return; }
    }
    let p;
    try { p = await position(); T.denied = false; }
    catch (e) { if (e?.code === 1) T.denied = true; T.working = true; showBadge(); return; }
    const { data, error } = await T.client.rpc("track_ping", {
      p_lat:p.coords.latitude, p_lng:p.coords.longitude, p_accuracy:p.coords.accuracy,
      p_battery:await battery(), p_source:(/android/i.test(navigator.userAgent) ? "android" : /iphone|ipad/i.test(navigator.userAgent) ? "ios" : "web") + "-web" });
    if (error) return;
    T.working = !!data?.tracking;
    if (data?.interval_min) T.intervalMin = data.interval_min;
    if (T.working) { T.lastSent = Date.now(); if (!data.skipped) T.lastAt = new Date(); }
    showBadge();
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
  document.removeEventListener("visibilitychange", onVis);
  window.removeEventListener("ada-punch", onPunch);
  if (T.badge) T.badge.style.display = "none";
}
function onVis() { if (document.visibilityState === "visible") tick(false); }
function onPunch(e) {
  const k = e?.detail?.kind;
  T.working = k === "out" ? false : null; T.lastSent = 0;
  if (k === "out") { showBadge(); return; }
  setTimeout(() => tick(true), 1500);
}
