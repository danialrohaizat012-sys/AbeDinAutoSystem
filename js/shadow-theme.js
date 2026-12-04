// Abe Din Auto – tema Terang untuk modul dalam Shadow DOM (Staff, Kehadiran, Profil, Perbelanjaan, Pemeriksaan, Runner, dll).
// Modul ditulis dengan warna gelap. Bila <html> ada kelas "ada-light", setiap <style> dalam shadow root ditukar:
//  - permukaan gelap  -> cerah (hue sama, jadi warna lencana kekal)
//  - teks cerah        -> gelap
//  - warna aksen (emas, merah, hijau) dikekalkan
// Asal disimpan dan dipulihkan bila kembali ke tema Gelap. Dimuat awal (sebelum modul) dalam app.html.
(() => {
  if (window.__adaShadowTheme) return; window.__adaShadowTheme = true;
  const roots = new Set(), cache = new Map();
  const isLight = () => document.documentElement.classList.contains("ada-light");

  // Pemboleh ubah warna bersama: nilai cerah yang dipilih tangan (lebih kemas daripada tukar automatik)
  const LIGHT_VARS = ":host{color-scheme:light;--bg:#f6f5f2;--card:#ffffff;--soft:#f4f2ed;--line:#e3ded2;--fg:#1c1914;--mute:#6b6455;"
    + "--ok-bg:#e3f5ea;--ng-bg:#fde8e6;--red:#fde8e6;--y-soft:#fbf3d4;--y-ink:#7a5b00;--red-ink:#a3271f;--hl:#e8b10b;--na:#8a857a}";

  const clamp = x => Math.max(0, Math.min(1, x));

  // ---------- V162: Pilihan tema (palet) ----------
  // Setiap tema = mod asas (gelap/terang) + tona permukaan (T) + warna aksen pengganti emas (A).
  // Warna status (hijau, merah, biru tepu) dikekalkan supaya maksudnya tidak berubah.
  const THEMES = window.ADA_THEMES = [
    { id: "asal", name: "Asal Emas", desc: "Gelap dengan aksen emas. Tema asal Abe Din Auto.", light: false, sw: ["#0c0f10", "#151a1b", "#30383a", "#fbd748", "#5fd3a2", "#f6f4f0"] },
    { id: "terang", name: "Terang Emas", desc: "Latar cerah dengan aksen emas.", light: true, sw: ["#f6f5f2", "#ffffff", "#e3ded2", "#e8b10b", "#16a34a", "#1c1914"] },
    { id: "arang", name: "Arang Lembut", desc: "Arang lembut dengan aksen hijau sage. Kurang silau.", light: false, T: { h: 150, s: .07, lift: .1 }, A: { h: 150, s: .24, l: .66 }, sw: ["#1a201e", "#232b28", "#2f3935", "#93b5a3", "#3d4a45", "#4a4458"] },
    { id: "malam", name: "Malam Biru", desc: "Gelap kebiruan dengan aksen biru langit.", light: false, T: { h: 215, s: .2, lift: .05 }, A: { h: 205, s: .7, l: .64 }, sw: ["#0f1520", "#17202e", "#2a3647", "#5fb4ea", "#5fd3a2", "#e8eef6"] },
    { id: "kabus", name: "Biru Kabus", desc: "Biru kabus yang sejuk dengan silau berkurang.", light: true, T: { h: 212, s: .22 }, A: { h: 212, s: .3, l: .62 }, sw: ["#e4e9ef", "#f1f4f7", "#cdd6e0", "#7f99b5", "#cfe0d6", "#e2d9e6"] },
    { id: "korporat", name: "Korporat", desc: "Kemas dan profesional untuk kerja harian.", light: true, T: { h: 222, s: .16 }, A: { h: 224, s: .78, l: .66 }, sw: ["#eceef3", "#f7f8fb", "#d8dce6", "#6d8ff0", "#dff3e7", "#e3e8fb"] },
    { id: "minimal", name: "Minimal", desc: "Neutral ringkas tanpa warna berlebihan.", light: true, T: { h: 0, s: 0 }, A: { h: 0, s: 0, l: .8 }, sw: ["#f5f5f5", "#ffffff", "#e0e0e0", "#cccccc", "#e2f3e8", "#222222"] },
    { id: "ungu", name: "Ungu Lembut", desc: "Tona ungu lembut yang tenang.", light: true, T: { h: 275, s: .22 }, A: { h: 270, s: .5, l: .7 }, sw: ["#f1ecf5", "#faf7fc", "#e0d6ea", "#b39ae0", "#dff3e7", "#ece4f5"] },
    { id: "wabi", name: "Wabi-Sabi", desc: "Tona bumi semula jadi yang tenang.", light: true, T: { h: 45, s: .16 }, A: { h: 80, s: .2, l: .6 }, sw: ["#e8e5dc", "#f3f1ea", "#d4cfbf", "#a0a680", "#d6dbc8", "#ddd3d6"] },
  ];
  const themeOf = () => THEMES.find(t => t.id === document.documentElement.dataset.adaTheme) || null;
  const tintOf = () => { const t = themeOf(); return t && (t.T || t.A) ? t : null; };
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    return [h, s, l];
  }
  function hsl2rgb(h, s, l) {
    if (!s) { const v = Math.round(l * 255); return [v, v, v]; }
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t < 0 && (t += 1); t > 1 && (t -= 1); return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255));
  }
  const hex2 = n => n.toString(16).padStart(2, "0");
  // Tukar satu warna (r,g,b,a) untuk latar cerah
  function flip(r, g, b, a) {
    if (a < 1 && r + g + b === 0) return null;                    // bayang / lapisan gelap: kekal
    if (r === 255 && g === 255 && b === 255) return a < .35 ? [0, 0, 0, Math.min(.08, a * 1.1)] : null;   // putih: kekal (teks atas butang); lut sinar -> gelap halus
    const [h, s, l] = rgb2hsl(r, g, b);
    if (s >= .45 && l >= .35 && l <= .66) return null;           // aksen tepu: emas, merah, hijau, biru
    let nl;
    if (l < .2) nl = 1 - l * .32;                                  // permukaan gelap -> sangat cerah (tona kekal)
    else if (l < .35) nl = .93 - (l - .2) * 1.1;                   // permukaan bertona / sempadan
    else nl = 1 - l;                                               // teks cerah -> gelap
    const ns = l < .35 ? Math.min(1, s * 1.15) : s;
    return [...hsl2rgb(h, ns, clamp(nl)), a];
  }
  const out = (c, a, short) => c ? (a < 1 ? `rgba(${c[0]},${c[1]},${c[2]},${+c[3].toFixed(3)})` : `#${hex2(c[0])}${hex2(c[1])}${hex2(c[2])}`) : short;
  function tintRGB(r, g, b, a, th) {
    if (a < 1 && r + g + b === 0) return null;                                   // bayang
    const [h, s, l] = rgb2hsl(r, g, b), hd = h * 360;
    if (s >= .45 && hd >= 36 && hd <= 60 && l >= .3 && l <= .88) {               // emas / kuning aksen -> aksen tema
      if (!th.A) return null;
      return [...hsl2rgb(th.A.h / 360, th.A.s, clamp(l * .4 + th.A.l * .6)), a];
    }
    if (s >= .3) return null;                                                     // warna status: kekal
    if (!th.T) return null;
    if (l > .985 && !th.light) return null;                                       // teks putih tulen (mod gelap): kekal
    let nl = l;
    if (th.T.lift && l < .3) nl = l + th.T.lift * (1 - l / .3);                    // cerahkan permukaan gelap sedikit
    const w = l > .9 ? .6 : l < .08 ? .7 : 1;
    return [...hsl2rgb(th.T.h / 360, clamp(th.T.s * w), clamp(nl)), a];
  }
  const tcache = new Map();
  function tintCss(css, th) {
    const key = th.id + "\u0001" + css;
    if (tcache.has(key)) return tcache.get(key);
    const t = css.replace(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![\w-])/g, (m, x) => {
        const e = x.length <= 4 ? x.split("").map(c => c + c).join("") : x;
        const r = parseInt(e.slice(0, 2), 16), g = parseInt(e.slice(2, 4), 16), b = parseInt(e.slice(4, 6), 16), a = e.length === 8 ? parseInt(e.slice(6, 8), 16) / 255 : 1;
        return out(tintRGB(r, g, b, a, th), a, m);
      })
      .replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/g, (m, r, g, b, a) => out(tintRGB(+r, +g, +b, a == null ? 1 : +a, th), a == null ? 1 : +a, m));
    if (tcache.size > 400) tcache.clear();
    tcache.set(key, t);
    return t;
  }
  window.adaTintCss = tintCss;
  // Warna pertama dalam nilai latar: kekal (aksen) atau ditukar (permukaan gelap)?
  const HEXRE = /#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![\w-])/;
  function rgbaOf(tok) {
    let m = tok.match(HEXRE);
    if (m) { const x = m[1], e = x.length <= 4 ? x.split("").map(c => c + c).join("") : x; return [parseInt(e.slice(0, 2), 16), parseInt(e.slice(2, 4), 16), parseInt(e.slice(4, 6), 16), e.length === 8 ? parseInt(e.slice(6, 8), 16) / 255 : 1]; }
    m = tok.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/); if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
    if (/\bblack\b/.test(tok)) return [0, 0, 0, 1];
    return null;
  }
  const PROTECT = s => s.replace(/#/g, "#\u0000").replace(/rgb/g, "r\u0000gb");
  // Teks putih: kekal putih atas latar aksen, jadi gelap atas permukaan yang dicerahkan; plat/lencana hitam tulen dikekalkan
  function blockFix(body) {
    const col = body.match(/(^|;)\s*color\s*:\s*(#fff(?:fff)?|white|#ffffff)\s*(?=;|$|!)/i);
    if (!col) return body;
    const bg = body.match(/(^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i);
    const v = bg ? bg[2] : "";
    const c = v ? rgbaOf(v) : null;
    if (c && c[3] >= .9 && c[0] <= 10 && c[1] <= 10 && c[2] <= 10) return PROTECT(body);              // plat nombor hitam: kekal
    const accent = v && (/var\(--(?!bg|card|soft|line)/.test(v) || (c && flip(c[0], c[1], c[2], c[3]) === null && !(c[0] + c[1] + c[2] === 0)));
    if (accent) return body;
    return body.replace(col[0], `${col[1]}color:#\u00001c1914`);
  }
  function convert(css) {
    if (cache.has(css)) return cache.get(css);
    let t = css.replace(/\{([^{}]*)\}/g, (m, b) => "{" + blockFix(b) + "}")
      .replace(/color-scheme\s*:\s*dark/g, "color-scheme:light")
      // pemboleh ubah warna teks atas butang (--pri-fg dll.) kekal gelap
      .replace(/(--[\w-]*-fg\s*:\s*)(#[0-9a-fA-F]{3,8})/g, (m, p, v) => p + v.replace("#", "#\u0000"))
      .replace(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![\w-])/g, (m, x) => {
        const e = x.length <= 4 ? x.split("").map(c => c + c).join("") : x;
        const r = parseInt(e.slice(0, 2), 16), g = parseInt(e.slice(2, 4), 16), b = parseInt(e.slice(4, 6), 16), a = e.length === 8 ? parseInt(e.slice(6, 8), 16) / 255 : 1;
        return out(flip(r, g, b, a), a, m);
      })
      .replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/g, (m, r, g, b, a) => out(flip(+r, +g, +b, a == null ? 1 : +a), a == null ? 1 : +a, m))
      .replace(/#\u0000/g, "#").replace(/r\u0000gb/g, "rgb");
    t += "\n" + LIGHT_VARS;
    cache.set(css, t);
    return t;
  }
  // mod semasa: kunci unik (terang/gelap + tema) — gaya ditukar semula bila kunci berubah
  const modeKey = () => (isLight() ? "L" : "D") + ":" + (tintOf()?.id || "");
  function restyle(st, make) {
    const key = modeKey(), active = key !== "D:";
    if (st.__adaLight && st.textContent !== st.__adaLightText) { st.__adaLight = false; st.__adaOrig = st.textContent; }   // modul tulis semula gaya
    if (!active) { if (st.__adaLight) { st.__adaLight = false; st.textContent = st.__adaOrig; } return; }
    if (st.__adaLight && st.__adaKey === key) return;
    if (!st.__adaLight) st.__adaOrig = st.textContent;
    st.__adaLightText = make(st.__adaOrig); st.__adaKey = key; st.__adaLight = true; st.textContent = st.__adaLightText;
  }
  const shadowCss = css => { let t = isLight() ? convert(css) : css; const th = tintOf(); return th ? tintCss(t, th) : t; };
  function apply(root) { root.querySelectorAll("style").forEach(st => restyle(st, shadowCss)); }
  const orig = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const r = orig.call(this, init); roots.add(r);
    new MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(n => n.nodeName === "STYLE" || n.querySelector?.("style")))) apply(r); })
      .observe(r, { childList: true, subtree: true });
    queueMicrotask(() => apply(r));
    return r;
  };
  // Gaya gelap yang dimasukkan terus dalam halaman (cth. Laporan Jualan) — kecuali gaya yang sudah ada peraturan ada-light
  const pageLight = css => convert(css).replace(/\n:host\{[^}]*\}$/, "");
  const flipPage = st => !!st.closest?.("#ada-cloud-view") && !/ada-light/.test(st.__adaOrig || st.textContent);
  const sync = () => { roots.forEach(r => { if (r.host?.isConnected === false) roots.delete(r); else apply(r); }); applyPage(); };
  function applyPage() {
    const th = tintOf();
    document.querySelectorAll("style").forEach(st => {
      if (st.hasAttribute("data-ada-notint")) return;
      const flip = isLight() && flipPage(st);
      if (!flip && !th) { if (st.__adaLight) { if (st.textContent === st.__adaLightText) st.textContent = st.__adaOrig; st.__adaLight = false; } return; }
      restyle(st, css => { const t = flip ? pageLight(css) : css; return th ? tintCss(t, th) : t; });
    });
    linkPass(th);
  }
  // Fail CSS luaran (css/*.css): bila tema aktif, salinan berwarna dimasukkan dan fail asal dimatikan
  const linkText = new Map();
  function linkPass(th) {
    document.querySelectorAll('link[rel="stylesheet"]').forEach(ln => {
      const href = ln.getAttribute("href") || ""; if (!/^(\.\/)?css\//.test(href)) return;
      let clone = ln.__adaClone;
      if (!th) { if (clone) { clone.remove(); ln.__adaClone = null; } ln.disabled = false; return; }
      const go = txt => {
        const base = new URL(ln.href, location.href);
        const fixed = txt.replace(/url\((['"]?)(?!data:|https?:|\/)([^)'"]+)\1\)/g, (m, q, u) => `url(${q}${new URL(u, base).href}${q})`);
        if (!ln.__adaClone) { clone = document.createElement("style"); clone.setAttribute("data-ada-notint", ""); ln.after(clone); ln.__adaClone = clone; }
        ln.__adaClone.textContent = tintCss(fixed, th); ln.disabled = true; done();
      };
      if (linkText.has(ln.href)) go(linkText.get(ln.href));
      else fetch(ln.href).then(r => r.ok ? r.text() : Promise.reject(r.status)).then(t => { linkText.set(ln.href, t); if (tintOf()) go(t); }).catch(() => done());
    });
    if (!th) done();
  }
  let doneT = setTimeout(() => done(), 2500);
  function done() { if (![...document.querySelectorAll('link[rel="stylesheet"]')].some(l => /^(\.\/)?css\//.test(l.getAttribute("href") || "") && tintOf() && !l.__adaClone)) { clearTimeout(doneT); const h = document.documentElement; if (h.classList.contains("ada-pal-wait")) h.classList.remove("ada-pal-wait"); } }
  let pend = false;
  const startPage = () => new MutationObserver(ms => { if (pend || !ms.some(m => [...m.addedNodes].some(n => n.nodeName === "STYLE" || n.querySelector?.("style")))) return; pend = true; queueMicrotask(() => { pend = false; applyPage(); }); })
    .observe(document.body, { childList: true, subtree: true });
  if (document.body) startPage(); else document.addEventListener("DOMContentLoaded", startPage);
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-ada-theme"] });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync); else sync();
  window.adaShadowThemeConvert = convert;   // untuk ujian
})();
