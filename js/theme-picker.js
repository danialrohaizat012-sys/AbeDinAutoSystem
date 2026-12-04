// V162: Pemilih tema (macam "Choose your appearance"). Tema disimpan untuk peranti ini sahaja (localStorage).
// Enjin warna ada dalam js/shadow-theme.js (window.ADA_THEMES, data-ada-theme pada <html>).
const KEY = 'ada_theme2';
const themes = () => window.ADA_THEMES || [];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function currentTheme() {
  let id = ''; try { id = localStorage.getItem(KEY) || ''; } catch (_) {}
  const t = themes().find(x => x.id === id);
  if (t) return t;
  return themes().find(x => x.id === (document.documentElement.classList.contains('ada-light') ? 'terang' : 'asal')) || themes()[0];
}

export function setTheme(id) {
  const t = themes().find(x => x.id === id) || themes()[0]; if (!t) return;
  const h = document.documentElement;
  h.classList.toggle('ada-light', !!t.light);
  if (t.T || t.A) h.dataset.adaTheme = t.id; else delete h.dataset.adaTheme;
  try { localStorage.setItem(KEY, t.id); localStorage.setItem('ada_theme', t.light ? 'light' : 'dark'); } catch (_) {}
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t.sw[0]);
  window.dispatchEvent(new CustomEvent('ada-theme-change', { detail: t }));
}

function preview(t) {
  const [bg, card, line, acc, ok, ink] = t.sw;
  const bar = (w, c, h = 4) => `<i style="display:block;width:${w}%;height:${h}px;border-radius:3px;background:${c};margin:0 0 6px"></i>`;
  return `<div class="tp-prev" style="background:${bg};border-color:${line}">
    <div class="tp-side" style="background:${t.light ? card : bg};border-right:1px solid ${line}">${bar(80, acc)}${bar(80, ink + '55')}${bar(80, ink + '55')}</div>
    <div class="tp-main">${bar(55, acc, 5)}<div class="tp-tiles"><b style="background:${card};border:1px solid ${line}"></b><b style="background:${ok}"></b><b style="background:${acc}55"></b></div>
      <div class="tp-card" style="background:${card};border:1px solid ${line}">${bar(100, line, 3)}${bar(100, line, 3)}${bar(70, line, 3)}</div></div></div>`;
}

export function openThemePicker() {
  if (document.getElementById('ada-theme-picker')) return;
  const start = currentTheme()?.id;
  const wrap = document.createElement('div');
  wrap.id = 'ada-theme-picker';
  wrap.innerHTML = `<style>
#ada-theme-picker{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:rgba(0,0,0,.45);padding:16px}
#ada-theme-picker .tp{width:min(980px,100%);max-height:calc(100dvh - 32px);display:flex;flex-direction:column;background:#eef0f3;color:#1d2229;border-radius:22px;box-shadow:0 20px 60px rgba(0,0,0,.35);overflow:hidden}
html:not(.ada-light) #ada-theme-picker .tp{background:#171b1d;color:#eef0f0}
#ada-theme-picker .tp-h{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:20px 22px 14px;border-bottom:1px solid rgba(128,128,128,.25)}
#ada-theme-picker .tp-h h2{margin:0;font-size:22px}#ada-theme-picker .tp-h p{margin:4px 0 0;opacity:.75;font-size:14px}
#ada-theme-picker .tp-x{width:44px;height:44px;border-radius:12px;border:2px solid currentColor;background:transparent;color:inherit;font-size:18px;cursor:pointer;flex:none;opacity:.8}
#ada-theme-picker .tp-g{overflow:auto;padding:18px 22px;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
#ada-theme-picker .tp-c{all:unset;box-sizing:border-box;cursor:pointer;display:grid;gap:8px;padding:12px;border-radius:16px;border:1.5px solid rgba(128,128,128,.35);background:rgba(255,255,255,.5)}
html:not(.ada-light) #ada-theme-picker .tp-c{background:rgba(255,255,255,.04)}
#ada-theme-picker .tp-c:focus-visible{outline:3px solid #5b8def;outline-offset:2px}
#ada-theme-picker .tp-c.on{border:2.5px solid currentColor;box-shadow:0 0 0 3px rgba(128,128,128,.18)}
#ada-theme-picker .tp-prev{height:118px;border-radius:12px;border:1px solid;display:grid;grid-template-columns:28% 1fr;overflow:hidden}
#ada-theme-picker .tp-side{padding:12px 10px}#ada-theme-picker .tp-main{padding:12px}
#ada-theme-picker .tp-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:4px 0 8px}#ada-theme-picker .tp-tiles b{height:24px;border-radius:5px}
#ada-theme-picker .tp-card{border-radius:6px;padding:8px}
#ada-theme-picker .tp-n{display:flex;justify-content:space-between;align-items:center;gap:6px;font-weight:800;font-size:16px}
#ada-theme-picker .tp-n small{font-size:12.5px;font-weight:700;white-space:nowrap}
#ada-theme-picker .tp-d{font-size:13px;opacity:.78;line-height:1.4;min-height:36px}
#ada-theme-picker .tp-sw{display:flex;gap:6px}#ada-theme-picker .tp-sw i{width:20px;height:20px;border-radius:50%;border:1px solid rgba(128,128,128,.5)}
#ada-theme-picker .tp-f{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 22px;border-top:1px solid rgba(128,128,128,.25)}
#ada-theme-picker .tp-f .l{display:flex;gap:10px;align-items:center}
#ada-theme-picker .tp-mode{font-size:12.5px;font-weight:700;padding:5px 10px;border-radius:999px;background:rgba(128,128,128,.18)}
#ada-theme-picker .tp-b{min-height:44px;padding:0 18px;border-radius:12px;font:inherit;font-weight:700;cursor:pointer;border:1.5px solid rgba(128,128,128,.5);background:transparent;color:inherit}
#ada-theme-picker .tp-b.pri{background:#3d4f63;border-color:#3d4f63;color:#fff}
@media(max-width:560px){#ada-theme-picker{padding:0;place-items:end stretch}#ada-theme-picker .tp{border-radius:20px 20px 0 0;max-height:92dvh}#ada-theme-picker .tp-g{grid-template-columns:1fr 1fr;gap:10px;padding:14px}#ada-theme-picker .tp-prev{height:84px}#ada-theme-picker .tp-d{display:none}}
</style>
<div class="tp" role="dialog" aria-modal="true" aria-labelledby="tp-title">
  <div class="tp-h"><div><h2 id="tp-title">Pilih tema paparan</h2><p>Pilihan disimpan untuk peranti ini sahaja.</p></div><button type="button" class="tp-x" data-tp-x aria-label="Tutup">✕</button></div>
  <div class="tp-g" data-tp-g></div>
  <div class="tp-f"><div class="l"><span class="tp-mode" data-tp-mode></span><button type="button" class="tp-b" data-tp-reset>Set semula</button></div><button type="button" class="tp-b pri" data-tp-done>Siap</button></div>
</div>`;
  document.body.appendChild(wrap);
  const g = wrap.querySelector('[data-tp-g]');
  const paint = () => {
    const cur = currentTheme()?.id;
    g.innerHTML = themes().map(t => `<button type="button" class="tp-c${t.id === cur ? ' on' : ''}" data-tp="${esc(t.id)}" aria-pressed="${t.id === cur}">
      ${preview(t)}<div class="tp-n"><span>${esc(t.name)}</span>${t.id === cur ? '<small>✓ Dipilih</small>' : ''}</div>
      <div class="tp-d">${esc(t.desc)}</div><div class="tp-sw">${t.sw.map(c => `<i style="background:${c}"></i>`).join('')}</div></button>`).join('');
    wrap.querySelector('[data-tp-mode]').textContent = document.documentElement.classList.contains('ada-light') ? '☀ Terang' : '☾ Gelap';
  };
  paint();
  g.addEventListener('click', e => { const b = e.target.closest('[data-tp]'); if (!b) return; setTheme(b.dataset.tp); paint(); g.querySelector(`[data-tp="${b.dataset.tp}"]`)?.focus(); });
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  wrap.querySelector('[data-tp-x]').onclick = close;
  wrap.querySelector('[data-tp-done]').onclick = close;
  wrap.querySelector('[data-tp-reset]').onclick = () => { setTheme('asal'); paint(); };
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  wrap.querySelector(`[data-tp="${start}"]`)?.focus();
}
