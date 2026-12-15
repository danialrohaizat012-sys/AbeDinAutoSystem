// Abe Din Auto – jambatan app Android (android-app/, Capacitor). Tiada kesan dalam pelayar biasa.
// 1) Kongsi fail: WebView Android tiada navigator.share, jadi kita sediakan navigator.share/canShare
//    yang simpan fail ke cache telefon dan buka menu Kongsi native (WhatsApp, Telegram, dll).
// 2) Notifikasi push: Firebase Cloud Messaging (aktif bila app dibina dengan google-services.json).
//    Token disimpan melalui push_subscribe_fcm() (V185_PUSH_FCM.sql); Edge Function send-push hantar ke FCM.
(function () {
  "use strict";
  const C = () => window.Capacitor;
  const native = () => !!C()?.isNativePlatform?.();
  const P = name => (C()?.isPluginAvailable?.(name) ? C().Plugins[name] : null);

  /* ---------- 1) kongsi fail ---------- */
  function blobToB64(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = rej; r.readAsDataURL(blob); });
  }
  const safeName = n => String(n || "fail").replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "fail";
  async function nativeShare(data) {
    data = data || {};
    const Share = P("Share"), FS = P("Filesystem");
    if (!Share) throw new DOMException("Share tidak tersedia", "NotAllowedError");
    const files = [];
    if (data.files?.length && FS) {
      const dir = "kongsi-" + Date.now();
      for (const f of data.files) {
        const r = await FS.writeFile({ path: dir + "/" + safeName(f.name), data: await blobToB64(f), directory: "CACHE", recursive: true });
        files.push(r.uri);
      }
    }
    const text = [data.text, data.url && !String(data.text || "").includes(data.url) ? data.url : ""].filter(Boolean).join("\n");
    const opt = { title: data.title || "Abe Din Auto", dialogTitle: data.title || "Kongsi" };
    if (text) opt.text = text;
    if (files.length) opt.files = files; else if (data.url) opt.url = data.url;
    try { await Share.share(opt); }
    catch (e) { if (/cancel/i.test(e?.message || "")) throw new DOMException("Dibatalkan", "AbortError"); throw e; }
  }
  function installShare() {
    if (!native() || !P("Share") || navigator.__adaNativeShare) return;
    try {
      Object.defineProperty(navigator, "share", { configurable:true, value:nativeShare });
      Object.defineProperty(navigator, "canShare", { configurable:true, value:d => !d?.files?.length || !!P("Filesystem") });
      navigator.__adaNativeShare = true;
    } catch (_) {}
  }
  installShare();
  document.addEventListener("DOMContentLoaded", installShare);

  /* ---------- 2) notifikasi push (FCM) ---------- */
  const N = { client:null, state:"nosupport", token:null, bound:false };
  const pushAvail = () => native() && !!P("PushNotifications");

  function openPage(page) {
    if (!page) return;
    const pg = page === "staff" ? "settings" : page;
    if (pg === "ejen") { location.href = "/agent.html"; return; }
    if (pg === "tiktok") { location.href = "/tiktok-leads.html"; return; }
    if (typeof window.adaOpenPage === "function" && window.adaOpenPage(pg)) return;
    location.href = "/app.html?admin=1&page=" + encodeURIComponent(pg);
  }
  function bind() {
    if (N.bound) return; N.bound = true;
    const PN = P("PushNotifications"), LN = P("LocalNotifications");
    PN.addListener("registration", async t => {
      N.token = t.value; N.state = "on";
      try { await N.client?.rpc("push_subscribe_fcm", { p_token:t.value, p_ua:navigator.userAgent.slice(0, 200) }); } catch (_) {}
    });
    PN.addListener("registrationError", () => { N.state = "off"; });
    // app sedang dibuka: FCM tidak papar sendiri, jadi papar melalui notifikasi tempatan
    PN.addListener("pushNotificationReceived", n => {
      if (!LN) return;
      const d = n.data || {};
      LN.schedule({ notifications:[{ id:Math.floor(Math.random() * 2e9), title:n.title || d.title || "Abe Din Auto", body:n.body || d.body || "", extra:{ page:d.page || "" } }] }).catch(() => {});
    });
    PN.addListener("pushNotificationActionPerformed", a => openPage(a?.notification?.data?.page));
    LN?.addListener?.("localNotificationActionPerformed", a => openPage(a?.notification?.extra?.page));
  }
  async function enable(prompt) {
    const PN = P("PushNotifications");
    let perm = await PN.checkPermissions();
    if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") {
      if (!prompt) { N.state = "off"; return; }
      perm = await PN.requestPermissions();
    }
    if (perm.receive !== "granted") { N.state = "denied"; throw new Error("Kebenaran notifikasi ditolak. Benarkan dalam Tetapan telefon → App → ADA Sistem → Notifikasi."); }
    bind();
    try { await PN.createChannel?.({ id:"ada-umum", name:"Notifikasi sistem", importance:5, vibration:true }); } catch (_) {}
    await PN.register();
    N.state = "on";
  }

  window.adaNative = {
    isNative:native,
    pushAvailable:pushAvail,
    pushState:() => N.state,
    // dipanggil oleh app.html selepas log masuk; minta kebenaran sekali secara automatik
    async startPush(client) {
      if (!pushAvail()) return;
      N.client = client;
      try { await enable(true); } catch (_) {}
    },
    async enablePush(client) { if (client) N.client = client; await enable(true); },
    async disablePush() {
      try { if (N.token) await N.client?.from("push_subscriptions").delete().eq("endpoint", "fcm:" + N.token); } catch (_) {}
      try { await P("PushNotifications")?.unregister(); } catch (_) {}
      N.state = "off"; N.token = null;
    },
  };
})();
