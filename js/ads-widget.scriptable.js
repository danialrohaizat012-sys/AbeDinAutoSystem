// Abe Din Ads: widget iPhone (app Scriptable). Baca sahaja.
// Jalankan sekali dalam Scriptable untuk tampal kunci widget.
const API = 'https://buzpdyvvoiqgbeventwm.supabase.co/rest/v1/rpc/ada_ads_widget';
const PUBLIC_KEY = 'sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0';
const PAGE = 'https://abedinauto.my/app.html?admin=1&page=marketingads';
const SLOT = 'ada_ads_widget_key';

async function askKey() {
  const a = new Alert();
  a.title = 'Kunci widget';
  a.message = 'Tampal kunci dari Analisis Facebook Ads > Lanjutan > Widget iPhone.';
  a.addSecureTextField('Kunci');
  a.addAction('Simpan');
  a.addCancelAction('Batal');
  if (await a.presentAlert() === -1) return;
  const k = a.textFieldValue(0).trim();
  if (k) Keychain.set(SLOT, k);
}

async function load() {
  const files = FileManager.local();
  const cache = files.joinPath(files.documentsDirectory(), 'ada-ads-widget.json');
  try {
    const req = new Request(API);
    req.method = 'POST';
    req.headers = { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' };
    req.body = JSON.stringify({ p_key: Keychain.get(SLOT) });
    req.timeoutInterval = 15;
    const data = JSON.parse(await req.loadString());
    if (!data || !data.accounts) return { error: 'Kunci tidak sah. Buka skrip dalam Scriptable.' };
    files.writeString(cache, JSON.stringify(data));
    return data;
  } catch (e) {
    if (files.fileExists(cache)) return { ...JSON.parse(files.readString(cache)), offline: true };
    return { error: 'Tiada sambungan.' };
  }
}

// Total stays empty when nothing is reported; empty is never shown as zero.
const sum = (rows, key) => (rows || []).some(r => r[key] != null)
  ? rows.reduce((t, r) => t + Number(r[key] || 0), 0) : null;
const rm = v => v == null ? '—' : 'RM' + (v >= 1000 ? Math.round(v).toLocaleString('en-MY') : v.toFixed(2));
const arrow = (now, before) => now == null || !(before > 0) ? ''
  : (now > before ? '▲' : now < before ? '▼' : '') + Math.abs(Math.round((now / before - 1) * 100)) + '%';

function text(stack, value, size, color, bold) {
  const t = stack.addText(String(value));
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = new Color(color);
  t.minimumScaleFactor = 0.6;
  t.lineLimit = 1;
  return t;
}

function build(data) {
  const w = new ListWidget();
  w.backgroundColor = new Color('#111214');
  w.url = PAGE;
  w.setPadding(14, 14, 14, 14);
  text(w, 'ABE DIN ADS · 7 HARI', 11, '#e9c349', true);
  w.addSpacer(8);
  if (data.error) {
    text(w, data.error, 12, '#ffffff').lineLimit = 3;
    return w;
  }
  const spend = sum(data.accounts, 'spend'), chats = sum(data.accounts, 'chats');
  const oldSpend = sum(data.previous, 'spend'), oldChats = sum(data.previous, 'chats');
  const unit = spend != null && chats > 0 ? spend / chats : null;
  const oldUnit = oldSpend != null && oldChats > 0 ? oldSpend / oldChats : null;
  const items = [
    ['Belanja', rm(spend), arrow(spend, oldSpend)],
    ['Chat', chats == null ? '—' : chats, arrow(chats, oldChats)],
    ['Kos/chat', rm(unit), arrow(unit, oldUnit)],
  ];
  if (config.widgetFamily === 'small') {
    for (const [label, value, delta] of items) {
      const row = w.addStack();
      row.centerAlignContent();
      text(row, label, 11, '#9a9a9a');
      row.addSpacer();
      text(row, value, 14, '#ffffff', true);
      w.addSpacer(4);
    }
  } else {
    const row = w.addStack();
    items.forEach(([label, value, delta], i) => {
      if (i) row.addSpacer();
      const col = row.addStack();
      col.layoutVertically();
      text(col, label, 11, '#9a9a9a');
      text(col, value, 20, '#ffffff', true);
      text(col, delta || ' ', 11, '#9a9a9a');
    });
  }
  w.addSpacer();
  const count = data.alert && (data.alert.title.match(/\d+/) || [])[0];
  text(w, count ? '● ' + count + ' amaran hari ini' : 'Tiada amaran hari ini', 12, count ? '#e5837d' : '#7fb08a', true);
  if (count && config.widgetFamily !== 'small') text(w, data.alert.body, 10, '#9a9a9a');
  text(w, (data.offline ? 'Luar talian · ' : '') + 'sehingga ' + data.end_date, 9, '#6f6f6f');
  return w;
}

if (!config.runsInWidget) await askKeyIfNeeded();
const data = Keychain.contains(SLOT) ? await load() : { error: 'Buka skrip dalam Scriptable untuk masukkan kunci.' };
const widget = build(data);
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();

async function askKeyIfNeeded() {
  if (Keychain.contains(SLOT)) {
    const data = await load();
    if (!data.error) return;
  }
  await askKey();
}
