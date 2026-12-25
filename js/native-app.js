// Abe Din Auto – jambatan app Android (android-app/, Capacitor). Tiada kesan dalam pelayar biasa.
// 1) Kongsi fail & cetak/simpan PDF (lihat 1b): WebView Android tiada navigator.share, jadi kita sediakan navigator.share/canShare
//    yang simpan fail ke cache telefon dan buka menu Kongsi native (WhatsApp, Telegram, dll).
// 2) Notifikasi push: Firebase Cloud Messaging (aktif bila app dibina dengan google-services.json).
//    Token disimpan melalui push_subscribe_fcm() (V185_PUSH_FCM.sql); Edge Function send-push hantar ke FCM.
(function () {
  "use strict";
  // V251: page dibuka terus dari simpanan telefon; bila server ada versi lebih baharu, service worker beritahu di sini.
  navigator.serviceWorker?.addEventListener?.("message", e => {
    if (e.data?.type !== "ada-versi-baharu" || document.getElementById("ada-versi")) return;
    const b = document.createElement("button"); b.id = "ada-versi"; b.type = "button"; b.textContent = "🔄 Versi baharu sedia · Tekan untuk kemas kini";
    b.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);top:calc(12px + env(safe-area-inset-top));z-index:2147483000;border:0;border-radius:99px;padding:11px 18px;background:#f1c64c;color:#111;font:700 14px system-ui,sans-serif;box-shadow:0 8px 26px rgba(0,0,0,.45);max-width:92vw";
    b.onclick = () => location.reload(); document.body?.append(b); setTimeout(() => b.remove(), 20000);
  });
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

  /* ---------- 1b) cetak / simpan PDF & muat turun ---------- */
  // WebView Android tiada tetingkap baru (window.open('')) dan window.print() tidak berbuat apa-apa.
  // * Dokumen yang ditulis ke tetingkap baru (slip gaji, surat, perjanjian, laporan) -> dialog Cetak Android
  //   (pilih "Simpan sebagai PDF"). Gambar ditukar ke data URL dahulu supaya tidak hilang.
  // * window.print() halaman semasa -> cetak WebView semasa.
  // * w.location.href = url -> buka pautan seperti biasa (pelayar / WhatsApp).
  // * <a download> dengan blob:/data: -> fail disimpan & menu Kongsi dibuka.
  function blobToDataUrl(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(blob); });
  }
  async function printHtmlDoc(html, name) {
    const Pr = P("Printer"); if (!Pr) return;
    let out = html;
    try {
      const doc = new DOMParser().parseFromString(html, "text/html");
      doc.querySelectorAll("script").forEach(s => s.remove());
      if (!doc.querySelector("base")) { const b = doc.createElement("base"); b.href = location.origin + "/"; doc.head.prepend(b); }
      await Promise.all([...doc.querySelectorAll("img[src]")].map(async im => {
        const src = im.getAttribute("src"); if (!src || src.startsWith("data:")) return;
        try { const r = await fetch(new URL(src, location.href).href); if (r.ok) im.setAttribute("src", await blobToDataUrl(await r.blob())); } catch (_) {}
      }));
      name = name || doc.title;
      out = "<!doctype html>" + doc.documentElement.outerHTML;
    } catch (_) {}
    try { await Pr.printHtml({ html:out, name:safeName(name || "Abe Din Auto") }); }
    catch (e) { alert("Gagal buka cetakan: " + (e?.message || e)); }
  }
  function fakeWindow(origOpen) {
    let buf = "", done = false, closed = false;
    const flush = () => { if (done || !buf.trim()) return; done = true; const h = buf; setTimeout(() => printHtmlDoc(h), 50); };
    const loc = { assign:u => go(u), replace:u => go(u), toString:() => "about:blank" };
    function go(u) { closed = true; if (u) origOpen(String(u), "_blank"); }
    Object.defineProperty(loc, "href", { get:() => "about:blank", set:go });
    const doc = {
      open() { buf = ""; done = false; return doc; }, write(...s) { buf += s.join(""); }, writeln(...s) { buf += s.join("") + "\n"; },
      close() { flush(); }, title:"", images:[], body:null, addEventListener() {},
    };
    const w = { opener:null, document:doc, location:loc, focus() {}, blur() {}, print() { flush(); }, addEventListener() {}, removeEventListener() {},
      close() { closed = true; }, get closed() { return closed; } };
    Object.defineProperty(w, "location", { get:() => loc, set:go });
    return w;
  }
  async function saveAndShare(href, filename) {
    try {
      const blob = await (await fetch(href)).blob();
      const name = filename || "fail-" + Date.now();
      await nativeShare({ files:[new File([blob], name, { type:blob.type || "application/octet-stream" })], title:name });
    } catch (e) { if (e?.name !== "AbortError") alert("Gagal simpan fail: " + (e?.message || e)); }
  }
  function installPrint() {
    if (!native() || window.__adaNativePrint) return;
    window.__adaNativePrint = true;
    if (P("Printer")) {
      window.print = () => { P("Printer").printWebView({ name:safeName(document.title || "Abe Din Auto") }).catch(() => {}); };
      const origOpen = window.open.bind(window);
      window.open = function (url, target, features) {
        if (!url || url === "about:blank") return fakeWindow(origOpen);
        return origOpen(url, target, features);
      };
    }
    const isLocal = a => a && a.hasAttribute("download") && /^(blob:|data:)/.test(a.href || "");
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (isLocal(this)) { saveAndShare(this.href, this.getAttribute("download")); return; }
      return origClick.call(this);
    };
    document.addEventListener("click", e => {
      const a = e.target?.closest?.("a[download]");
      if (isLocal(a)) { e.preventDefault(); saveAndShare(a.href, a.getAttribute("download")); }
    }, true);
  }
  installPrint();

  /* ---------- 1c) butang Back Android ---------- */
  // Tanpa ini, butang/gerak Back terus menutup app (dan memberhentikan jejak lokasi).
  // Urutan: tutup dialog yang terbuka -> kembali ke halaman sebelum -> kecilkan app (tidak ditutup).
  function installBack() {
    const A = P("App"); if (!native() || !A || window.__adaBack) return;
    window.__adaBack = true;
    A.addListener("backButton", ({ canGoBack }) => {
      const dlg = [...document.querySelectorAll("dialog[open]")].pop();
      if (dlg) { dlg.close(); return; }
      if (canGoBack) { history.back(); return; }
      A.minimizeApp();
    });
  }
  installBack();

  /* ---------- 1d) pilih Kamera atau Galeri ---------- */
  // WebView Android hanya buka kamera bila input ada atribut capture; tanpa itu staff cuma nampak galeri/fail.
  function installPicker() {
    if (!native() || C().getPlatform?.() !== "android" || window.__adaPicker) return;
    window.__adaPicker = true;
    const kind = i => { const a = (i.accept || "").split(",").map(x => x.trim()); return a.includes("image/*") ? "image" : a.includes("video/*") ? "video" : null; };
    const needs = i => i instanceof HTMLInputElement && i.type === "file" && !i.disabled && !i.hasAttribute("capture") && !i.__adaGo && !!kind(i);
    const origClick = HTMLInputElement.prototype.click;
    function ask(input) {
      const video = kind(input) === "video", d = document.createElement("dialog");
      d.style.cssText = "border:0;border-radius:18px;padding:18px;width:min(320px,88vw);background:#151b1d;color:#fff;font:600 16px system-ui,sans-serif";
      const go = cam => {
        d.close(); input.__adaGo = true; if (cam) input.setAttribute("capture", "environment");
        try { origClick.call(input); } finally { setTimeout(() => { input.__adaGo = false; if (cam) input.removeAttribute("capture"); }, 1500); }
      };
      const add = (t, y, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.onclick = fn;
        b.style.cssText = "display:block;width:100%;margin:8px 0 0;padding:14px;border-radius:12px;font:inherit;border:1px solid #2a3133;" + (y ? "background:#f1c64c;color:#111" : "background:transparent;color:#fff"); d.append(b); };
      const h = document.createElement("div"); h.textContent = video ? "Tambah video" : "Tambah gambar"; d.append(h);
      add(video ? "🎥 Rakam video" : "📷 Ambil gambar", true, () => go(true));
      add(/pdf|,/.test(input.accept) && !video ? "🖼 Pilih dari galeri / fail" : "🖼 Pilih dari galeri", false, () => go(false));
      add("Batal", false, () => d.close());
      d.addEventListener("click", e => { e.stopPropagation(); if (e.target === d) d.close(); });
      d.addEventListener("close", () => d.remove());
      document.body.append(d); d.showModal();
    }
    document.addEventListener("click", e => { if (needs(e.target)) { e.preventDefault(); ask(e.target); } }, true);
    HTMLInputElement.prototype.click = function () { if (needs(this) && !this.isConnected) { ask(this); return; } return origClick.call(this); };
  }
  installPicker();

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
